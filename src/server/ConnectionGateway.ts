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
}

export interface ConnectionGatewayDeps {
  verifier: TokenVerifier
  dispatcher: CommandDispatcher
  resetModule: (module: ModuleName) => Promise<void>
  now?: () => number
}

/** Tokens longer than this are refused without being verified. */
export const MAX_TOKEN_LENGTH = 16 * 1024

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
  readonly #open = new Set<GatewaySocket>()
  readonly #authenticated = new Set<GatewaySocket>()
  /** Latest auth attempt per connection, so a slow earlier verification cannot override a later one. */
  readonly #authAttempt = new WeakMap<GatewaySocket, number>()

  constructor(deps: ConnectionGatewayDeps) {
    this.#verifier = deps.verifier
    this.#dispatcher = deps.dispatcher
    this.#resetModule = deps.resetModule
    this.#now = deps.now ?? Date.now
  }

  open(ws: GatewaySocket): void {
    ws.data.identity = null
    this.#open.add(ws)
  }

  close(ws: GatewaySocket): void {
    this.#open.delete(ws)
    this.#forget(ws)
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
    const attempt = (this.#authAttempt.get(ws) ?? 0) + 1
    this.#authAttempt.set(ws, attempt)
    const result = await this.#identify(token)
    // The connection may have closed, or a newer auth may have started, while we were verifying.
    if (!this.#open.has(ws) || this.#authAttempt.get(ws) !== attempt) return
    if (typeof result === 'string') {
      this.#forget(ws)
      send(ws, { type: 'auth', ok: false, error: result })
      return
    }
    ws.data.identity = result
    this.#authenticated.add(ws)
    send(ws, { type: 'auth', ok: true, user: { id: result.id, name: result.name, role: result.role } })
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
    return identityFromClaims(claims) ?? 'invalid-token'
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
    await this.#dispatcher.handle(ws, command, { [Symbol.iterator]: () => this.#recipients()[Symbol.iterator]() })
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
