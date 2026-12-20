import { generateId } from '../shared/generateId'
import { EventId } from '../shared/types'
import type { Role } from '../shared/auth/role'

/** Pre-account queue key: shared by whoever used the browser. Dropped, never replayed, when a per-user key is used. */
const LEGACY_QUEUE_KEY = 'ludinator:queue'
/** Prefix of the per-user queue keys (`ludinator:queue:<sub>`). */
const USER_QUEUE_PREFIX = `${LEGACY_QUEUE_KEY}:`
const NOT_CONNECTED = 'WebSocket not connected'
const OFFLINE = 'offline'
const CONNECTION_LOST = 'connection-lost'

interface DirectCommand {
  module: string
  action: string
  payload: unknown
  /** True once retried after an `unauthenticated` ack. */
  retried: boolean
  /** Waiting for re-identification before its single retry. */
  awaitingAuth: boolean
  resolve: (data: unknown) => void
  reject: (err: Error) => void
}

interface QueueCommand {
  id: EventId
  module: string
  action: string
  payload: unknown
  timestamp: number
  retries: number
}

interface StateMessage {
  type: 'state'
  module: string
  data: unknown
}

interface AckMessage {
  id: EventId
  ok: boolean
  error?: string
}

interface AuthMessage {
  type: 'auth'
  ok: boolean
  user?: AuthenticatedUser
  error?: string
  /** On auth ok: ms left before the token expires, on the server clock. */
  expiresIn?: number
}

type IncomingMessage = StateMessage | AckMessage | AuthMessage

export interface AuthenticatedUser {
  id: string
  name: string
  role: Role
}

export interface CommandRejection {
  module: string
  action: string
  error: string
  id?: EventId
  payload?: unknown
}

/** A command persisted in the offline queue and not yet acknowledged. */
export interface PendingCommand {
  id: EventId
  module: string
  action: string
  payload: unknown
  timestamp: number
}

export interface WsClientOptions {
  getToken?: () => Promise<string>
  /** localStorage key of the offline queue, one per user (`ludinator:queue:<sub>`). */
  queueKey?: string
}

/**
 * The token is renewed on the socket this long before the server would expire it: a bit more than the
 * 30 s under which getToken refreshes, so the renewal always carries a new token.
 */
const RENEW_BEFORE_EXPIRY_MS = 35_000
/**
 * Shortest wait before a renewal: a token already close to expiry (or a failed refresh) is retried
 * after this, never in a tight loop. getToken refreshes a token with less than 30 s left.
 */
const RENEWAL_FLOOR_MS = 5_000
/** A replayed command without ack after this delay closes the socket (see `#ackOrStop`). */
const ACK_TIMEOUT_MS = 20_000

/** Never replayed from the offline queue: irreversible, they go through sendNow only. */
const NEVER_REPLAYED_MODULES: readonly string[] = ['admin']

interface ConnectionInfo {
  connected: boolean
  queueLength: number
}

function readQueue(key: string): QueueCommand[] {
  try {
    const queue: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(queue) ? queue : []
  } catch { return [] }
}

function writeQueue(key: string, queue: QueueCommand[]): void {
  localStorage.setItem(key, JSON.stringify(queue))
}

/** The account's own offline queue key (`ludinator:queue:<sub>`): a command typed by one user is never replayed under another. */
export function userQueueKey(sub: string): string {
  return `${USER_QUEUE_PREFIX}${sub}`
}

/**
 * An account's persisted offline queue, read and discarded without a connection (the no-role page,
 * which has no WsClient). WsClient keeps its own queue through the same helpers.
 */
export class StoredQueue {
  readonly #key: string

  constructor(key: string) {
    this.#key = key
  }

  /** Commands persisted and not yet acknowledged, oldest first. */
  pendingCommands(): ReadonlyArray<PendingCommand> {
    return readQueue(this.#key).map(({ id, module, action, payload, timestamp }) => ({ id, module, action, payload, timestamp }))
  }

  /** Removes the key: these commands are never sent. */
  discardQueue(): void {
    localStorage.removeItem(this.#key)
  }
}

/** Removes the other accounts' empty queues (`[]`): nothing of a signed-out account lingers. Non-empty ones are kept. */
function dropEmptyQueues(ownKey: string): void {
  const keys: string[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key !== null && key !== ownKey && key.startsWith(USER_QUEUE_PREFIX)) keys.push(key)
  }
  for (const key of keys) if (localStorage.getItem(key)?.trim() === '[]') localStorage.removeItem(key)
}

/**
 * WebSocket client with offline queue support
 * Automatically reconnects and queues commands when offline
 * Commands are persisted to localStorage and retried on reconnection
 */
export class WsClient {
  readonly #url: string
  readonly #queueKey: string
  readonly #stored: StoredQueue
  #ws: WebSocket | null = null
  #connected: boolean = false
  #pendingAcks: Map<EventId, { resolve: () => void; reject: (err: Error) => void }> = new Map()
  #pendingResponses: Map<EventId, { resolve: (data: unknown) => void; reject: (err: Error) => void }> = new Map()
  #stateHandlers: Record<string, ((data: unknown) => void)[]> = {}
  #connectionHandlers: ((info: ConnectionInfo) => void)[] = []
  #retryDelay: number = 1000
  #connectionPromise: Promise<void> | null = null
  #connectionResolve: (() => void) | null = null
  #sending: Set<EventId> = new Set()
  readonly #getToken: (() => Promise<string>) | undefined
  #authInFlight: boolean = false
  #reconnect: boolean = true
  #offlineWaiters: Set<(err: Error) => void> = new Set()
  /** Ids of irreversible commands dropped from the queue, whose offline caller is told `not-replayed`. */
  #dropped: Set<EventId> = new Set()
  #authenticatedHandlers: ((user: AuthenticatedUser) => void)[] = []
  #authFailedHandlers: ((error: string) => void)[] = []
  #rejectedHandlers: ((rejection: CommandRejection) => void)[] = []
  /** Commands sent with sendNow, awaiting their ack: never in the persisted queue. */
  #direct: Map<EventId, DirectCommand> = new Map()
  /** Generation of the running queue replay; bumped to stop it. */
  #flushRun: number = 0
  /** True while a queue replay runs: send() then only appends, the replay sends it in turn. */
  #flushing: boolean = false
  #releaseFlush: (() => void) | null = null
  #renewalTimer: ReturnType<typeof setTimeout> | null = null

  constructor(url: string, options: WsClientOptions = {}) {
    this.#url = url
    this.#getToken = options.getToken
    this.#queueKey = options.queueKey ?? LEGACY_QUEUE_KEY
    this.#stored = new StoredQueue(this.#queueKey)
    // Another user's commands (or nobody's) must never be replayed under this identity.
    if (this.#queueKey !== LEGACY_QUEUE_KEY) {
      localStorage.removeItem(LEGACY_QUEUE_KEY)
      dropEmptyQueues(this.#queueKey)
    }
    this.#connectionPromise = new Promise((resolve) => {
      this.#connectionResolve = resolve
    })
    this.#connect()
  }

  /** True once identified (auth ok), until the connection drops. */
  get connected(): boolean {
    return this.#connected
  }

  #loadQueue(): QueueCommand[] {
    return readQueue(this.#queueKey)
  }

  #saveQueue(queue: QueueCommand[]): void {
    writeQueue(this.#queueKey, queue)
  }

  #markConnected(): void {
    this.#connected = true
    this.#retryDelay = 1000
    this.#notifyConnection()
    this.#connectionResolve?.()
    this.#connectionResolve = null
    this.#retryDirect()
    this.#flushQueue()
  }

  #markDisconnected(): void {
    this.#connected = false
    if (!this.#connectionResolve) {
      this.#connectionPromise = new Promise((resolve) => {
        this.#connectionResolve = resolve
      })
    }
    this.#notifyConnection()
  }

  /** Single-flight: at most one auth message awaiting its reply at any time. */
  #authenticate(renewal = false): void {
    const getToken = this.#getToken
    const ws = this.#ws
    if (!getToken || !ws || this.#authInFlight) return
    this.#authInFlight = true
    getToken().then(
      (token) => {
        if (this.#ws !== ws) return // late token for a replaced socket: ignore
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'auth', token }))
        } else {
          this.#authInFlight = false
        }
      },
      () => {
        if (this.#ws !== ws) return
        this.#authInFlight = false
        // A renewal ahead of expiry: the identity is still valid, keep the socket and try again shortly.
        // If the identity expired meanwhile (unauthenticated ack), nothing else would recover: reconnect.
        if (renewal && this.#connected) {
          this.#scheduleRenewal(RENEWAL_FLOOR_MS)
          return
        }
        // Session needs a re-login: send nothing, keep the queue, retry via the reconnect delay.
        ws.close()
      }
    )
  }

  /**
   * Re-identifies on the same socket with a fresh token before the server expires this one,
   * so the connection never drops to « Hors ligne » at each token expiry.
   */
  #scheduleRenewal(delay: number): void {
    this.#cancelRenewal()
    const ws = this.#ws
    this.#renewalTimer = setTimeout(() => {
      this.#renewalTimer = null
      if (this.#ws === ws && this.#connected) this.#authenticate(true)
    }, Math.max(delay, RENEWAL_FLOOR_MS))
  }

  #cancelRenewal(): void {
    if (this.#renewalTimer === null) return
    clearTimeout(this.#renewalTimer)
    this.#renewalTimer = null
  }

  /** Definitive refusal: no retry loop, nobody keeps waiting. Commands stay in the persisted queue. */
  #stopReconnecting(): void {
    this.#reconnect = false
    this.#cancelRenewal()
    const error = new Error('auth-refused')
    for (const reject of this.#offlineWaiters) reject(error)
    this.#offlineWaiters.clear()
    const pending = [...this.#pendingResponses.values()]
    this.#pendingResponses.clear()
    for (const p of pending) p.reject(error)
  }

  #handleAuth(msg: AuthMessage): void {
    if (msg.error === 'expired' && this.#authInFlight) return // the pending reply settles the state
    this.#authInFlight = false
    if (msg.ok && msg.user) {
      if (typeof msg.expiresIn === 'number' && Number.isFinite(msg.expiresIn)) {
        this.#scheduleRenewal(msg.expiresIn - RENEW_BEFORE_EXPIRY_MS)
      }
      // A renewal on a socket still identified changes nothing for the connection: no notification, no replay.
      if (!this.#connected) this.#markConnected()
      for (const h of this.#authenticatedHandlers) h(msg.user)
      return
    }
    if (msg.error === 'expired') {
      this.#markDisconnected()
      this.#authenticate()
      return
    }
    if (msg.error === 'no-role') this.#stopReconnecting()
    for (const h of this.#authFailedHandlers) h(msg.error ?? 'unknown')
    this.#ws?.close()
  }

  #connect(): void {
    this.#ws = new WebSocket(this.#url)

    this.#ws.onopen = () => {
      if (this.#getToken) {
        this.#authenticate()
        return
      }
      this.#markConnected()
    }

    this.#ws.onclose = () => {
      this.#authInFlight = false
      this.#cancelRenewal()
      // In-flight commands are replayed from the queue after the next auth; their callers keep waiting.
      this.#sending.clear()
      this.#stopFlush()
      // sendNow commands are never replayed: whether the server ran them is unknown, say so.
      this.#rejectDirect(new Error(CONNECTION_LOST))
      this.#markDisconnected()
      this.#scheduleReconnect()
    }

    this.#ws.onerror = () => {
      if (this.#ws) {
        this.#ws.close()
      }
    }

    this.#ws.onmessage = ({ data }: MessageEvent<string>) => {
      const msg: IncomingMessage = JSON.parse(data)
      if ('type' in msg && msg.type === 'state') {
        const handlers = this.#stateHandlers[msg.module] ?? []
        for (const h of handlers) h(msg.data)
        return
      }
      if ('type' in msg && msg.type === 'auth') {
        this.#handleAuth(msg)
        return
      }
      if ('id' in msg) {
        const ackMsg = msg as AckMessage
        if (this.#settleDirect(ackMsg)) return
        this.#sending.delete(ackMsg.id)
        if (!ackMsg.ok && ackMsg.error === 'unauthenticated' && this.#getToken) {
          // Token expired: the command stays queued and is replayed after re-authentication.
          this.#markDisconnected()
          this.#authenticate()
          return
        }
        const queued = this.#loadQueue().find(c => c.id === ackMsg.id)
        this.#removeFromQueue(ackMsg.id)
        this.#notifyConnection()
        if (!ackMsg.ok && queued) {
          const rejection: CommandRejection = {
            module: queued.module, action: queued.action, error: ackMsg.error ?? 'Unknown error', id: queued.id, payload: queued.payload,
          }
          for (const h of this.#rejectedHandlers) h(rejection)
        }
        
        // Gérer les ACK standard (ok/error)
        const ackCallbacks = this.#pendingAcks.get(ackMsg.id)
        if (ackCallbacks) {
          this.#pendingAcks.delete(ackMsg.id)
          ackMsg.ok ? ackCallbacks.resolve() : ackCallbacks.reject(new Error(ackMsg.error ?? 'Unknown error'))
          return
        }

        if (ackMsg.ok !== undefined) {
          const responseCallbacks = this.#pendingResponses.get(ackMsg.id)
          if (responseCallbacks) {
            this.#pendingResponses.delete(ackMsg.id)
            if (ackMsg.ok) {
              const { id, ok, ...responseData } = ackMsg as unknown as Record<string, unknown>
              responseCallbacks.resolve(responseData)
            } else {
              responseCallbacks.reject(new Error(ackMsg.error ?? 'Unknown error'))
            }
          }
        }
      }
    }
  }

  /** Settles a sendNow ack; false when the ack belongs to a queued command. */
  #settleDirect(ackMsg: AckMessage): boolean {
    const direct = this.#direct.get(ackMsg.id)
    if (!direct) return false
    this.#direct.delete(ackMsg.id)
    if (ackMsg.ok) {
      const { id, ok, ...responseData } = ackMsg as unknown as Record<string, unknown>
      direct.resolve(responseData)
      return true
    }
    const error = ackMsg.error ?? 'Unknown error'
    if (error === 'unauthenticated' && this.#getToken && !direct.retried) {
      // Token expired: the server did not run it. Re-identify, then retry it once (see #retryDirect).
      this.#direct.set(ackMsg.id, { ...direct, retried: true, awaitingAuth: true })
      this.#markDisconnected()
      this.#authenticate()
      return true
    }
    if (error !== 'unauthenticated') {
      for (const h of this.#rejectedHandlers) h({ module: direct.module, action: direct.action, error, id: ackMsg.id, payload: direct.payload })
    } else {
      this.#markDisconnected()
      this.#authenticate()
    }
    direct.reject(new Error(error))
    return true
  }

  /** After re-identification, resends the sendNow commands refused as unauthenticated (once each). */
  #retryDirect(): void {
    const ws = this.#ws
    if (!ws || ws.readyState !== WebSocket.OPEN) return
    for (const [id, direct] of this.#direct) {
      if (!direct.awaitingAuth) continue
      this.#direct.set(id, { ...direct, awaitingAuth: false })
      ws.send(JSON.stringify({ id, module: direct.module, action: direct.action, payload: direct.payload }))
    }
  }

  #rejectDirect(error: Error): void {
    const pending = [...this.#direct.values()]
    this.#direct.clear()
    for (const d of pending) d.reject(error)
  }

  #scheduleReconnect(): void {
    if (!this.#reconnect) return
    setTimeout(() => {
      this.#retryDelay = Math.min(this.#retryDelay * 2, 30000)
      this.#connect()
    }, this.#retryDelay)
  }

  #notifyConnection(): void {
    const queue = this.#loadQueue()
    for (const h of this.#connectionHandlers) {
      h({ connected: this.#connected, queueLength: queue.length })
    }
  }

  #removeFromQueue(id: EventId): void {
    const queue = this.#loadQueue()
    const updated = queue.filter(c => c.id !== id)
    if (updated.length === queue.length) return // not queued (or the queue was discarded): write nothing
    this.#saveQueue(updated)
  }

  #incrementRetry(id: EventId): void {
    const queue = this.#loadQueue()
    if (!queue.some(c => c.id === id)) return // not queued (or the queue was discarded): write nothing
    const updated = queue.map(c => c.id === id ? { ...c, retries: c.retries + 1 } : c)
    this.#saveQueue(updated)
  }

  /** Registers a waiter on an ack; a replayed command keeps its original caller waiting on the same ack. */
  #awaitAck(id: EventId, resolve: (data: unknown) => void, reject: (err: Error) => void): void {
    const previous = this.#pendingResponses.get(id)
    this.#pendingResponses.set(id, {
      resolve: (data) => { previous?.resolve(data); resolve(data) },
      reject: (err) => { previous?.reject(err); reject(err) },
    })
  }

  async #sendNow(cmd: QueueCommand): Promise<unknown> {
    return new Promise((resolve, reject) => {
      this.#awaitAck(cmd.id, resolve, reject)
      this.#sending.add(cmd.id)
      if (this.#ws && this.#ws.readyState === WebSocket.OPEN) {
        this.#ws.send(JSON.stringify(cmd))
      } else {
        reject(new Error(NOT_CONNECTED))
      }
    })
  }

  /** Sends a queued command on the current socket; false when it is not open. */
  #transmit(cmd: QueueCommand): boolean {
    const ws = this.#ws
    if (!ws || ws.readyState !== WebSocket.OPEN) return false
    this.#sending.add(cmd.id)
    ws.send(JSON.stringify(cmd))
    return true
  }

  /** Ends the running replay (socket closed, or a newer replay starts): it stops at its current command. */
  #stopFlush(): void {
    this.#flushRun++
    this.#flushing = false
    const release = this.#releaseFlush
    this.#releaseFlush = null
    release?.()
  }

  /** Resolves on the command's ack, whatever it says, or when the running replay is stopped. Never rejects. */
  /**
   * Waits for the ack of a replayed command. Watchdog: no ack after ACK_TIMEOUT_MS on a socket that stays
   * open (e.g. a send dropped under server backpressure) closes it, so the reconnection replays the queue
   * (idempotent: the command id is the event id) instead of blocking every later command.
   */
  #ackOrStop(id: EventId): Promise<void> {
    const ws = this.#ws
    return new Promise((resolve) => {
      const watchdog = setTimeout(() => { if (this.#ws === ws) ws?.close() }, ACK_TIMEOUT_MS)
      const done = () => { clearTimeout(watchdog); resolve() }
      this.#releaseFlush = done
      this.#awaitAck(id, done, done)
    })
  }

  /**
   * Replays the queue one command at a time, in order. A single replay runs at a time: a newer one
   * (after re-identification) or a dropped socket stops the previous one, which never settles a caller.
   * Callers are settled only by acks (or the definitive auth-refused).
   * The queue is re-read before each command, so commands appended by send() meanwhile go out after the older ones.
   */
  async #flushQueue(): Promise<void> {
    this.#stopFlush()
    const run = this.#flushRun
    this.#flushing = true
    const handled = new Set<EventId>()
    try {
      for (;;) {
        const cmd = this.#loadQueue().find(c => !handled.has(c.id))
        if (!cmd) return
        handled.add(cmd.id)
        if (NEVER_REPLAYED_MODULES.includes(cmd.module)) {
          this.#dropUnreplayable(cmd)
          continue
        }
        // Already on the wire (sent by send() or before a re-identification on this socket): wait for its ack.
        if (!this.#sending.has(cmd.id) && !this.#transmit(cmd)) {
          this.#incrementRetry(cmd.id)
          this.#notifyConnection()
          return
        }
        await this.#ackOrStop(cmd.id)
        if (run !== this.#flushRun) return
      }
    } finally {
      if (run === this.#flushRun) this.#flushing = false
    }
  }

  /** An irreversible command found in the queue: removed, never sent, and reported. */
  #dropUnreplayable(cmd: QueueCommand): void {
    this.#removeFromQueue(cmd.id)
    this.#notifyConnection()
    const waiting = this.#pendingResponses.get(cmd.id)
    if (waiting) {
      this.#pendingResponses.delete(cmd.id)
      waiting.reject(new Error('not-replayed'))
    } else {
      this.#dropped.add(cmd.id) // its offline caller registers after the flush started
    }
    for (const h of this.#rejectedHandlers) h({ module: cmd.module, action: cmd.action, error: 'not-replayed', id: cmd.id, payload: cmd.payload })
  }

  async send(module: string, action: string, payload: unknown = {}): Promise<unknown> {
    const cmd: QueueCommand = { 
      id: generateId(), 
      module, 
      action, 
      payload,
      timestamp: Date.now(),
      retries: 0
    }
    
    // Always queue the command for persistence
    const queue = this.#loadQueue()
    queue.push(cmd)
    this.#saveQueue(queue)
    this.#notifyConnection()

    // A replay is running: only appended, the replay sends it after the older ones, in order.
    // Its caller waits for the ack, across a dropped connection too (like an offline send).
    // Outside a replay it goes out at once, even if an earlier command awaits its ack: a lost ack blocks nothing.
    if (this.#connected && this.#flushing) {
      return new Promise((resolve, reject) => {
        this.#awaitAck(cmd.id, resolve, reject)
      })
    }

    // No replay running: send immediately
    if (this.#connected) {
      try {
        return await this.#sendNow(cmd)
      } catch (err) {
        // An ack rejection is final; only a failed send is retried in flushQueue
        if (!(err instanceof Error) || err.message !== NOT_CONNECTED) throw err
        return new Promise((resolve, reject) => {
          this.#pendingResponses.set(cmd.id, { resolve, reject })
        })
      }
    }
    
    // Reconnection stopped after a definitive refusal: nobody would ever settle this waiter.
    // The command stays in the persisted queue, like the waiters rejected at refusal time.
    if (!this.#reconnect) throw new Error('auth-refused')

    // If not connected, wait for connection and then flush
    return new Promise((resolve, reject) => {
      this.#offlineWaiters.add(reject)
      this.#connectionPromise?.then(() => {
        if (!this.#offlineWaiters.delete(reject)) return
        if (this.#dropped.delete(cmd.id)) {
          reject(new Error('not-replayed'))
          return
        }
        // The flush on (re)connection sends the whole queue in order: just wait for the ack.
        this.#awaitAck(cmd.id, resolve, reject)
      })
    })
  }

  /**
   * For irreversible commands (ResetModule): sent only now, over an identified connection.
   * Never queued nor persisted, never replayed: rejects with `offline` when not connected and
   * authenticated, with `connection-lost` if the connection drops before the ack.
   */
  async sendNow(module: string, action: string, payload: unknown = {}): Promise<unknown> {
    const ws = this.#ws
    if (!this.#connected || !ws || ws.readyState !== WebSocket.OPEN) throw new Error(OFFLINE)
    const id = generateId()
    return new Promise((resolve, reject) => {
      this.#direct.set(id, { module, action, payload, retried: false, awaitingAuth: false, resolve, reject })
      ws.send(JSON.stringify({ id, module, action, payload }))
    })
  }

  onState(module: string, callback: (data: unknown) => void): void {
    if (!this.#stateHandlers[module]) {
      this.#stateHandlers[module] = []
    }
    this.#stateHandlers[module].push(callback)
  }

  onAuthenticated(callback: (user: AuthenticatedUser) => void): void {
    this.#authenticatedHandlers.push(callback)
  }

  onAuthFailed(callback: (error: string) => void): void {
    this.#authFailedHandlers.push(callback)
  }

  /** Commands persisted and not yet acknowledged (the offline queue), oldest first. Never includes sendNow commands. */
  pendingCommands(): ReadonlyArray<PendingCommand> {
    return this.#stored.pendingCommands()
  }

  /**
   * Forgets the offline queue (sign-out): its key is removed, its commands are never sent.
   * A command already on the wire may still be applied by the server.
   */
  discardQueue(): void {
    this.#stored.discardQueue()
    this.#notifyConnection()
  }

  onCommandRejected(callback: (rejection: CommandRejection) => void): void {
    this.#rejectedHandlers.push(callback)
  }

  onConnectionChange(callback: (info: ConnectionInfo) => void): void {
    this.#connectionHandlers.push(callback)
  }
}
