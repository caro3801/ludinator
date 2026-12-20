import type { CommandDispatcher, MessageSink } from './CommandDispatcher'
import type { TokenVerifier } from './auth/ports/TokenVerifier'
import { identityFromClaims, type Identity } from './auth/domain/Identity'
import { canExecute } from './auth/domain/permissions'
import { roleFromClaims } from '../shared/auth/role'
import type { ModuleName } from '../shared/types'

/** Per-connection state, stored in Bun's `ws.data`. */
export interface ConnectionData {
  identity: Identity | null
}

export interface GatewaySocket extends MessageSink {
  data: ConnectionData
  close(code?: number, reason?: string): void
}

/** Timer functions, injectable for tests. */
export interface GatewayTimers {
  set(fn: () => void, ms: number): unknown
  clear(handle: unknown): void
}

const SYSTEM_TIMERS: GatewayTimers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
}

export interface ConnectionGatewayDeps {
  verifier: TokenVerifier
  dispatcher: CommandDispatcher
  resetModule: (module: ModuleName) => Promise<void>
  now?: () => number
  timers?: GatewayTimers
}

/** Tokens longer than this are refused without being verified. */
export const MAX_TOKEN_LENGTH = 16 * 1024

/** Bun WebSocket options: no message larger than this is even parsed. */
export const WEBSOCKET_LIMITS = { maxPayloadLength: 64 * 1024 } as const

/** A connection that has not authenticated this long after opening is closed. */
export const AUTH_DEADLINE_MS = 10_000

/** A connection is closed after this many failed auth attempts in a row. */
export const MAX_FAILED_AUTH_ATTEMPTS = 5

/** WebSocket close code for policy violations. */
const POLICY_VIOLATION = 1008

const RESETTABLE_MODULES: readonly ModuleName[] = ['crew', 'fest']

interface Command {
  id: string
  module: string
  action: string
  payload: unknown
}

/**
 * Entry point of every WebSocket connection: identifies it from a Keycloak token,
 * checks the role on every command, and broadcasts state only to identified connections.
 * Never throws.
 */
export class ConnectionGateway {
  readonly #verifier: TokenVerifier
  readonly #dispatcher: CommandDispatcher
  readonly #resetModule: (module: ModuleName) => Promise<void>
  readonly #now: () => number
  readonly #timers: GatewayTimers
  readonly #open = new Set<GatewaySocket>()
  readonly #authenticated = new Set<GatewaySocket>()
  /** Connections with an auth being verified: any further auth on them is ignored until it settles. */
  readonly #authInFlight = new Set<GatewaySocket>()
  /** Pending auth deadline per connection, until its first successful auth. */
  readonly #deadline = new Map<GatewaySocket, unknown>()
  /** Auth attempts since the last success, counted when each starts. */
  readonly #failures = new WeakMap<GatewaySocket, number>()

  constructor(deps: ConnectionGatewayDeps) {
    this.#verifier = deps.verifier
    this.#dispatcher = deps.dispatcher
    this.#resetModule = deps.resetModule
    this.#now = deps.now ?? Date.now
    this.#timers = deps.timers ?? SYSTEM_TIMERS
  }

  open(ws: GatewaySocket): void {
    ws.data.identity = null
    this.#open.add(ws)
    this.#deadline.set(ws, this.#timers.set(() => {
      this.#deadline.delete(ws)
      if (this.#open.has(ws) && !this.#authenticated.has(ws)) this.#reject(ws, 'auth-timeout')
    }, AUTH_DEADLINE_MS))
  }

  close(ws: GatewaySocket): void {
    this.#open.delete(ws)
    this.#clearDeadline(ws)
    this.#forget(ws)
  }

  #clearDeadline(ws: GatewaySocket): void {
    if (!this.#deadline.has(ws)) return
    this.#timers.clear(this.#deadline.get(ws))
    this.#deadline.delete(ws)
  }

  /** Closes a connection that broke a pre-auth rule. */
  #reject(ws: GatewaySocket, reason: 'auth-timeout' | 'too-many-auth-failures'): void {
    this.close(ws)
    ws.close(POLICY_VIOLATION, reason)
  }

  async message(ws: GatewaySocket, raw: string | Buffer): Promise<void> {
    try {
      const parsed = parse(raw)
      if (parsed === null) return
      if (parsed.type === 'auth') {
        await this.#authenticate(ws, parsed.token)
        return
      }
      if (typeof parsed.id !== 'string') return
      if (typeof parsed.module !== 'string' || typeof parsed.action !== 'string') {
        send(ws, { id: parsed.id, ok: false, error: 'bad-request' })
        return
      }
      const command = { id: parsed.id, module: parsed.module, action: parsed.action, payload: parsed.payload }
      try {
        await this.#command(ws, command)
      } catch (err) {
        logUnexpected(err)
        send(ws, { id: command.id, ok: false, error: 'internal' })
      }
    } catch (err) {
      logUnexpected(err)
    }
  }

  async #authenticate(ws: GatewaySocket, token: unknown): Promise<void> {
    // Single-flight per connection (the client is too): concurrent auths cannot multiply verifications
    // nor slip past the failure cap.
    if (this.#authInFlight.has(ws)) return
    const attempts = (this.#failures.get(ws) ?? 0) + 1
    this.#failures.set(ws, attempts)
    this.#authInFlight.add(ws)
    let result: Identity | 'invalid-token' | 'no-role'
    try {
      result = await this.#identify(token)
    } finally {
      this.#authInFlight.delete(ws)
    }
    // The connection may have closed while we were verifying.
    if (!this.#open.has(ws)) return
    // A renewal must keep the same account: a token of another account is refused like an invalid one
    // (the client's offline queue belongs to the first account).
    if (typeof result !== 'string' && this.#authenticated.has(ws) && ws.data.identity?.id !== result.id) result = 'invalid-token'
    if (typeof result === 'string') {
      this.#forget(ws)
      send(ws, { type: 'auth', ok: false, error: result })
      if (attempts >= MAX_FAILED_AUTH_ATTEMPTS) this.#reject(ws, 'too-many-auth-failures')
      return
    }
    this.#clearDeadline(ws)
    this.#failures.delete(ws)
    // A renewal (new token on a socket still identified) swaps the identity in place: the socket kept
    // receiving every broadcast, so no snapshot again.
    const renewal = this.#authenticated.has(ws)
    ws.data.identity = result
    this.#authenticated.add(ws)
    // expiresIn (server clock): the client renews its token on this socket ahead of it.
    const expiresIn = result.expiresAt - this.#now()
    send(ws, { type: 'auth', ok: true, user: { id: result.id, name: result.name, role: result.role }, expiresIn })
    if (renewal) return
    for (const { module, data } of this.#dispatcher.snapshots()) {
      send(ws, { type: 'state', module, data })
    }
  }

  async #identify(token: unknown): Promise<Identity | 'invalid-token' | 'no-role'> {
    if (typeof token !== 'string' || token === '' || token.length > MAX_TOKEN_LENGTH) return 'invalid-token'
    let claims: unknown
    try {
      claims = await this.#verifier.verify(token)
    } catch {
      console.warn('[auth] token rejected')
      return 'invalid-token'
    }
    if (roleFromClaims(claims) === null) return 'no-role'
    const identity = identityFromClaims(claims)
    // The verifier tolerates clock skew; the gateway expires identities at exp, so refuse one already past it.
    if (identity === null || this.#isExpired(identity)) return 'invalid-token'
    return identity
  }

  async #command(ws: GatewaySocket, command: Command): Promise<void> {
    const identity = this.#authenticated.has(ws) ? ws.data.identity : null
    if (identity !== null && this.#isExpired(identity)) this.#expire(ws)
    if (identity === null || this.#isExpired(identity)) {
      send(ws, { id: command.id, ok: false, error: 'unauthenticated' })
      return
    }
    if (!canExecute(identity.role, command.module, command.action)) {
      send(ws, { id: command.id, ok: false, error: 'forbidden' })
      return
    }
    if (command.module === 'admin') {
      await this.#admin(ws, command)
      return
    }
    await this.#dispatcher.handle(ws, command, { [Symbol.iterator]: () => this.#recipients()[Symbol.iterator]() }, { id: identity.id, role: identity.role })
  }

  async #admin(ws: GatewaySocket, command: Command): Promise<void> {
    // canExecute only lets admin/ResetModule through.
    const module = (command.payload as { module?: unknown } | null)?.module
    if (!RESETTABLE_MODULES.includes(module as ModuleName)) {
      send(ws, { id: command.id, ok: false, error: 'bad-request' })
      return
    }
    await this.#resetModule(module as ModuleName)
    send(ws, { id: command.id, ok: true })
    const snapshots = this.#dispatcher.snapshots()
    for (const client of this.#recipients()) {
      for (const { module, data } of snapshots) send(client, { type: 'state', module, data })
    }
  }

  /**
   * Who may receive a broadcast right now: identified connections whose token has not expired.
   * Expired ones are forgotten and told once, so a long-open tab stops receiving state.
   */
  #recipients(): GatewaySocket[] {
    const recipients: GatewaySocket[] = []
    for (const ws of [...this.#authenticated]) {
      const identity = ws.data.identity
      if (identity !== null && !this.#isExpired(identity)) recipients.push(ws)
      else this.#expire(ws)
    }
    return recipients
  }

  #isExpired(identity: Identity): boolean {
    return this.#now() >= identity.expiresAt
  }

  #expire(ws: GatewaySocket): void {
    this.#forget(ws)
    send(ws, { type: 'auth', ok: false, error: 'expired' })
  }

  #forget(ws: GatewaySocket): void {
    ws.data.identity = null
    this.#authenticated.delete(ws)
  }
}

function parse(raw: string | Buffer): Record<string, unknown> | null {
  try {
    const text = typeof raw === 'string' ? raw : new TextDecoder().decode(raw)
    const value: unknown = JSON.parse(text)
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null
  } catch {
    return null
  }
}

function logUnexpected(err: unknown): void {
  console.error(`[gateway] unexpected error: ${err instanceof Error ? err.name : 'unknown'}`)
}

function send(ws: MessageSink, message: unknown): void {
  ws.send(JSON.stringify(message))
}
