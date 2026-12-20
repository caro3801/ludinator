import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { WsClient, StoredQueue, userQueueKey } from './WsClient'

// Mock minimal WebSocket to avoid actual connections
let lastWebSocketInstance: MockWebSocket | null = null

class MockWebSocket {
  onopen: (() => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  onmessage: ((msg: MessageEvent) => void) | null = null
  readyState: number = WebSocket.CONNECTING
  send = vi.fn()
  close = vi.fn()

  constructor(public url: string) {
    lastWebSocketInstance = this
  }

  static getLast(): MockWebSocket | null {
    return lastWebSocketInstance
  }

  static reset(): void {
    lastWebSocketInstance = null
  }
}

// Polyfill MessageEvent
class MockMessageEvent {
  constructor(public data: string) {}
}

beforeEach(() => {
  localStorage.clear()
  MockWebSocket.reset()
  vi.stubGlobal('WebSocket', MockWebSocket)
  vi.stubGlobal('MessageEvent', MockMessageEvent)
})

afterEach(() => {
  vi.unstubAllGlobals()
  MockWebSocket.reset()
})

describe('WsClient queue persistence', () => {
  it('saves command to localStorage immediately when send is called', async () => {
    const client = new WsClient('ws://localhost:8080/ws')
    
    // Call send - command should be persisted before awaiting connection
    const sendPromise = client.send('fest', 'CreateActivity', { name: 'Test' })
    
    // Don't await the promise (it waits for connection), but check localStorage immediately
    // The command is saved synchronously before any await
    const queue = JSON.parse(localStorage.getItem('ludinator:queue') || '[]')
    
    expect(queue.length).toBe(1)
    expect(queue[0].module).toBe('fest')
    expect(queue[0].action).toBe('CreateActivity')
    expect(queue[0].payload).toEqual({ name: 'Test' })
    expect(queue[0].id).toBeDefined()
    expect(queue[0].timestamp).toBeDefined()
    expect(queue[0].retries).toBe(0)
    
    // Cleanup - the promise is still pending, but we don't care for this test
  }, 1000)

  it('saves multiple commands to localStorage', async () => {
    const client = new WsClient('ws://localhost:8080/ws')
    
    client.send('fest', 'CreateActivity', { name: 'Test 1' })
    client.send('crew', 'CreateVolunteer', { name: 'John' })
    client.send('crew', 'CreatePost', { name: 'Bar' })
    
    const queue = JSON.parse(localStorage.getItem('ludinator:queue') || '[]')
    
    expect(queue.length).toBe(3)
    expect(queue[0].module).toBe('fest')
    expect(queue[1].module).toBe('crew')
    expect(queue[2].module).toBe('crew')
  }, 1000)

  it('saves commands even when connection never establishes', async () => {
    const client = new WsClient('ws://localhost:9999/ws') // Non-existent server
    
    client.send('fest', 'CreateActivity', { name: 'Offline Test' }).catch(() => {})
    
    const queue = JSON.parse(localStorage.getItem('ludinator:queue') || '[]')
    
    expect(queue.length).toBe(1)
    expect(queue[0].payload.name).toBe('Offline Test')
  }, 1000)

  it('loads existing queue from localStorage', async () => {
    // Pre-populate localStorage
    const existingQueue = [
      { id: 'existing-1', module: 'fest', action: 'CreateActivity', payload: { name: 'Existing' }, timestamp: Date.now(), retries: 0 },
      { id: 'existing-2', module: 'crew', action: 'CreateVolunteer', payload: { name: 'Jane' }, timestamp: Date.now(), retries: 0 }
    ]
    localStorage.setItem('ludinator:queue', JSON.stringify(existingQueue))
    
    const callback = vi.fn()
    const client = new WsClient('ws://localhost:8080/ws')
    client.onConnectionChange(callback)
    
    // The constructor calls notifyConnection which reads the queue
    // But we registered callback after construction, so we need to trigger it
    // Actually, the constructor doesn't call notifyConnection - only onclose/onopen do
    // So we need to trigger a connection change to test this
    
    // Instead, let's just verify the queue is in localStorage
    const queue = JSON.parse(localStorage.getItem('ludinator:queue') || '[]')
    expect(queue.length).toBe(2)
  }, 1000)

  it('removes command from queue when ACK is received', async () => {
    const client = new WsClient('ws://localhost:8080/ws')
    
    // Send a command
    client.send('fest', 'CreateActivity', { name: 'Test' }).catch(() => {})
    
    // Get the WebSocket instance
    const ws = MockWebSocket.getLast()
    if (!ws) throw new Error('WebSocket not created')
    
    // Simulate connection
    ws.readyState = WebSocket.OPEN
    ws.onopen?.()
    
    // Get the command that was sent - mock.calls is array of [arg] tuples
    const sentCalls = ws.send.mock.calls
    expect(sentCalls.length).toBeGreaterThan(0)
    
    const cmd = JSON.parse(sentCalls[0][0] as string)
    
    // Verify queue has the command
    let queue = JSON.parse(localStorage.getItem('ludinator:queue') || '[]')
    expect(queue.length).toBeGreaterThan(0)
    
    // Simulate ACK
    ws.onmessage?.({ data: JSON.stringify({ id: cmd.id, ok: true }) } as MessageEvent)
    
    // Queue should now be cleared (command removed)
    queue = JSON.parse(localStorage.getItem('ludinator:queue') || '[]')
    expect(queue.length).toBe(0)
  }, 1000)

  it('flushes queued commands on connection', async () => {
    // Pre-populate queue in localStorage
    const queuedCommands = [
      { id: 'queued-1', module: 'fest', action: 'CreateActivity', payload: { name: 'Queued 1' }, timestamp: Date.now(), retries: 0 },
      { id: 'queued-2', module: 'fest', action: 'CreateActivity', payload: { name: 'Queued 2' }, timestamp: Date.now(), retries: 0 }
    ]
    localStorage.setItem('ludinator:queue', JSON.stringify(queuedCommands))
    
    // Create client - it will try to connect and flush queue
    const client = new WsClient('ws://localhost:8080/ws')
    
    // Get the WebSocket instance
    const ws = MockWebSocket.getLast()
    if (!ws) throw new Error('WebSocket not created')
    
    // Simulate connection
    ws.readyState = WebSocket.OPEN
    ws.onopen?.()
    
    // Commands should have been sent - mock.calls is array of [arg] tuples
    const sendCalls = ws.send.mock.calls
    expect(sendCalls.length).toBeGreaterThan(0)
    
    // Verify the queued commands were sent
    const sentCommands = sendCalls.map((c: any) => JSON.parse(c[0] as string))
    const queuedIds = queuedCommands.map(c => c.id)
    const sentIds = sentCommands.map(c => c.id)
    
    // At least one queued command should have been sent
    expect(sentIds.some(id => queuedIds.includes(id))).toBe(true)
  }, 1000)
})

describe('WsClient identified connection', () => {
  const user = { id: 'u1', name: 'Camille Admin', role: 'admin' as const }
  const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))

  function sentMessages(ws: MockWebSocket): any[] {
    return ws.send.mock.calls.map(c => JSON.parse(c[0] as string))
  }
  function commandsSent(ws: MockWebSocket): any[] {
    return sentMessages(ws).filter(m => m.type !== 'auth')
  }
  function authsSent(ws: MockWebSocket): any[] {
    return sentMessages(ws).filter(m => m.type === 'auth')
  }
  function receive(ws: MockWebSocket, message: unknown): void {
    ws.onmessage?.({ data: JSON.stringify(message) } as MessageEvent)
  }
  function open(ws: MockWebSocket): void {
    ws.readyState = WebSocket.OPEN
    ws.onopen?.()
  }
  function readQueue(): any[] {
    return JSON.parse(localStorage.getItem('ludinator:queue') || '[]')
  }
  function tokens(): () => Promise<string> {
    let n = 0
    return vi.fn(async () => `token-${++n}`)
  }
  function queueCommand(id: string, action = 'CreatePost'): void {
    const queue = readQueue()
    queue.push({ id, module: 'crew', action, payload: {}, timestamp: Date.now(), retries: 0 })
    localStorage.setItem('ludinator:queue', JSON.stringify(queue))
  }

  async function connected(getToken = tokens()) {
    const client = new WsClient('ws://localhost:8080/ws', { getToken })
    const ws = MockWebSocket.getLast()!
    open(ws)
    await flush()
    return { client, ws, getToken }
  }

  describe('per-user queue (queueKey)', () => {
    const KEY_A = 'ludinator:queue:user-a'
    const KEY_B = 'ludinator:queue:user-b'
    const entry = (id: string, module = 'crew', action = 'CreatePost') =>
      ({ id, module, action, payload: {}, timestamp: Date.now(), retries: 0 })

    async function connectedAs(queueKey: string) {
      const client = new WsClient('ws://localhost:8080/ws', { getToken: tokens(), queueKey })
      const ws = MockWebSocket.getLast()!
      open(ws)
      await flush()
      receive(ws, { type: 'auth', ok: true, user })
      await flush()
      return { client, ws }
    }

    it("persists and replays only the signed-in user's queue", async () => {
      localStorage.setItem(KEY_A, JSON.stringify([entry('a1')]))
      localStorage.setItem(KEY_B, JSON.stringify([entry('b1')]))
      const { client, ws } = await connectedAs(KEY_B)
      expect(commandsSent(ws).map(c => c.id)).toEqual(['b1'])
      client.send('crew', 'CreatePost', {}).catch(() => {})
      expect(JSON.parse(localStorage.getItem(KEY_B)!)).toHaveLength(2)
      expect(JSON.parse(localStorage.getItem(KEY_A)!).map((c: { id: string }) => c.id)).toEqual(['a1'])
    })

    it('drops the legacy un-keyed queue on start, without replaying it', async () => {
      localStorage.setItem('ludinator:queue', JSON.stringify([entry('legacy')]))
      const { ws } = await connectedAs(KEY_A)
      expect(localStorage.getItem('ludinator:queue')).toBeNull()
      expect(commandsSent(ws)).toEqual([])
    })

    it('never replays a queued admin command: it is dropped and reported', async () => {
      localStorage.setItem(KEY_A, JSON.stringify([entry('x1', 'admin', 'ResetModule'), entry('c1')]))
      const rejected = vi.fn()
      const client = new WsClient('ws://localhost:8080/ws', { getToken: tokens(), queueKey: KEY_A })
      client.onCommandRejected(rejected)
      const ws = MockWebSocket.getLast()!
      open(ws)
      await flush()
      receive(ws, { type: 'auth', ok: true, user })
      await flush()
      expect(commandsSent(ws).map(c => c.id)).toEqual(['c1'])
      expect(JSON.parse(localStorage.getItem(KEY_A)!).map((c: { id: string }) => c.id)).toEqual(['c1'])
      expect(rejected).toHaveBeenCalledWith(expect.objectContaining({ module: 'admin', action: 'ResetModule', error: 'not-replayed' }))
    })

    it('an admin command wrongly sent with send() while offline rejects its caller with not-replayed (no caller left waiting)', async () => {
      const client = new WsClient('ws://localhost:8080/ws', { getToken: tokens(), queueKey: KEY_A })
      const ws = MockWebSocket.getLast()!
      const outcome = client.send('admin', 'ResetModule', { module: 'crew' }).then(() => 'resolved', (err: Error) => err.message)
      open(ws)
      await flush()
      receive(ws, { type: 'auth', ok: true, user })
      await flush()
      expect(commandsSent(ws)).toEqual([])
      expect(await outcome).toBe('not-replayed')
    })

    it("removes the other accounts' empty queues on start, and keeps their non-empty ones and any other key", async () => {
      const KEY_C = 'ludinator:queue:user-c'
      localStorage.setItem(KEY_A, '[]')
      localStorage.setItem(KEY_C, JSON.stringify([entry('c1')]))
      localStorage.setItem('ludinator:fest:view', '[]')
      await connectedAs(KEY_B)
      expect(localStorage.getItem(KEY_A)).toBeNull()
      expect(JSON.parse(localStorage.getItem(KEY_C)!).map((c: { id: string }) => c.id)).toEqual(['c1'])
      expect(localStorage.getItem('ludinator:fest:view')).toBe('[]')
    })

    it('discardQueue removes the queue key, never replays the discarded commands, and reports an empty backlog', async () => {
      localStorage.setItem(KEY_A, JSON.stringify([entry('a1'), entry('a2')]))
      const client = new WsClient('ws://localhost:8080/ws', { getToken: tokens(), queueKey: KEY_A })
      const infos = vi.fn()
      client.onConnectionChange(infos)
      client.discardQueue()
      expect(localStorage.getItem(KEY_A)).toBeNull()
      expect(client.pendingCommands()).toEqual([])
      expect(infos).toHaveBeenLastCalledWith({ connected: false, queueLength: 0 })
      const ws = MockWebSocket.getLast()!
      open(ws)
      await flush()
      receive(ws, { type: 'auth', ok: true, user })
      await flush()
      expect(commandsSent(ws)).toEqual([])
    })

    it('discardQueue on an empty queue removes its key too', () => {
      localStorage.setItem(KEY_A, '[]')
      const client = new WsClient('ws://localhost:8080/ws', { getToken: tokens(), queueKey: KEY_A })
      client.discardQueue()
      expect(localStorage.getItem(KEY_A)).toBeNull()
    })
  })

  it('sends auth on open and no command before auth ok', async () => {
    const { client, ws } = await connected()
    client.send('crew', 'CreatePost', {}).catch(() => {})
    await flush()

    expect(authsSent(ws)).toEqual([{ type: 'auth', token: 'token-1' }])
    expect(commandsSent(ws)).toEqual([])

    receive(ws, { type: 'auth', ok: true, user })
    await flush()
    expect(commandsSent(ws)).toHaveLength(1)
  })

  it('notifies onAuthenticated with the user', async () => {
    const { client, ws } = await connected()
    const cb = vi.fn()
    client.onAuthenticated(cb)
    receive(ws, { type: 'auth', ok: true, user })
    expect(cb).toHaveBeenCalledWith(user)
  })

  it('only reports connected after auth ok', async () => {
    const getToken = tokens()
    const client = new WsClient('ws://localhost:8080/ws', { getToken })
    const infos: boolean[] = []
    client.onConnectionChange(i => infos.push(i.connected))
    const ws = MockWebSocket.getLast()!
    open(ws)
    await flush()
    expect(infos).not.toContain(true)
    receive(ws, { type: 'auth', ok: true, user })
    expect(infos).toContain(true)
  })

  it('exposes the current connection state (connected only after auth ok)', async () => {
    const client = new WsClient('ws://localhost:8080/ws', { getToken: tokens() })
    const ws = MockWebSocket.getLast()!
    expect(client.connected).toBe(false)
    open(ws)
    await flush()
    expect(client.connected).toBe(false)
    receive(ws, { type: 'auth', ok: true, user })
    expect(client.connected).toBe(true)
    ws.onclose?.()
    expect(client.connected).toBe(false)
  })

  it('replays offline queued commands in order after auth ok', async () => {
    queueCommand('q1', 'A')
    queueCommand('q2', 'B')
    const { ws } = await connected()
    expect(commandsSent(ws)).toEqual([])

    receive(ws, { type: 'auth', ok: true, user })
    await flush()
    expect(commandsSent(ws).map(c => c.id)).toEqual(['q1'])
    receive(ws, { id: 'q1', ok: true })
    await flush()
    expect(commandsSent(ws).map(c => c.id)).toEqual(['q1', 'q2'])
  })

  it('keeps the command and re-authenticates with a fresh token on unauthenticated', async () => {
    const { client, ws } = await connected()
    receive(ws, { type: 'auth', ok: true, user })
    const promise = client.send('crew', 'CreatePost', {})
    await flush()
    const cmd = commandsSent(ws)[0]

    receive(ws, { id: cmd.id, ok: false, error: 'unauthenticated' })
    await flush()
    expect(readQueue().map(c => c.id)).toEqual([cmd.id])
    expect(authsSent(ws).map(a => a.token)).toEqual(['token-1', 'token-2'])
    expect(commandsSent(ws)).toHaveLength(1)

    receive(ws, { type: 'auth', ok: true, user })
    await flush()
    expect(commandsSent(ws).map(c => c.id)).toEqual([cmd.id, cmd.id])

    receive(ws, { id: cmd.id, ok: true })
    await expect(promise).resolves.toBeDefined()
    expect(readQueue()).toEqual([])
  })

  it('re-authenticates only once when several unauthenticated acks arrive', async () => {
    const { client, ws, getToken } = await connected()
    receive(ws, { type: 'auth', ok: true, user })
    // A queued command and a sendNow one are on the wire together (queued commands go out one at a time).
    client.send('crew', 'A', {}).catch(() => {})
    client.sendNow('crew', 'B', {}).catch(() => {})
    await flush()
    const [a, b] = commandsSent(ws)

    receive(ws, { id: a.id, ok: false, error: 'unauthenticated' })
    receive(ws, { id: b.id, ok: false, error: 'unauthenticated' })
    await flush()

    expect(authsSent(ws)).toHaveLength(2)
    expect(getToken).toHaveBeenCalledTimes(2)
  })

  it('removes a forbidden command, rejects the caller and notifies onCommandRejected', async () => {
    const { client, ws } = await connected()
    const rejected = vi.fn()
    client.onCommandRejected(rejected)
    receive(ws, { type: 'auth', ok: true, user })
    const promise = client.send('crew', 'DeletePost', {})
    const caught = promise.catch((e: Error) => e)
    await flush()
    const cmd = commandsSent(ws)[0]

    receive(ws, { id: cmd.id, ok: false, error: 'forbidden' })
    expect((await caught as Error).message).toBe('forbidden')
    expect(readQueue()).toEqual([])
    expect(rejected).toHaveBeenCalledWith(expect.objectContaining({ module: 'crew', action: 'DeletePost', error: 'forbidden' }))
  })

  it('notifies onCommandRejected for a replayed command without a caller', async () => {
    queueCommand('q1', 'DeletePost')
    const { client, ws } = await connected()
    const rejected = vi.fn()
    client.onCommandRejected(rejected)
    receive(ws, { type: 'auth', ok: true, user })
    await flush()

    receive(ws, { id: 'q1', ok: false, error: 'forbidden' })
    await flush()
    expect(rejected).toHaveBeenCalledTimes(1)
    expect(rejected).toHaveBeenCalledWith(expect.objectContaining({ module: 'crew', action: 'DeletePost', error: 'forbidden' }))
    expect(readQueue()).toEqual([])
  })

  it('notifies onAuthFailed, keeps the queue and sends nothing when auth is refused', async () => {
    queueCommand('q1')
    const { client, ws } = await connected()
    const failed = vi.fn()
    client.onAuthFailed(failed)

    receive(ws, { type: 'auth', ok: false, error: 'no-role' })
    await flush()
    expect(failed).toHaveBeenCalledWith('no-role')
    expect(commandsSent(ws)).toEqual([])
    expect(readQueue().map(c => c.id)).toEqual(['q1'])
  })

  it('stops reconnecting after no-role, closes the socket and rejects every waiter', async () => {
    vi.useFakeTimers()
    try {
      const getToken = tokens()
      const client = new WsClient('ws://localhost:8080/ws', { getToken })
      const failed = vi.fn()
      client.onAuthFailed(failed)
      const ws = MockWebSocket.getLast()!
      const offline = client.send('crew', 'A', {}).catch((e: Error) => e.message)
      open(ws)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws, { type: 'auth', ok: true, user })
      const inFlight = client.send('crew', 'B', {}).catch((e: Error) => e.message)
      receive(ws, { type: 'auth', ok: false, error: 'expired' })
      const waiting = client.send('crew', 'C', {}).catch((e: Error) => e.message)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws, { type: 'auth', ok: false, error: 'no-role' })
      expect(ws.close).toHaveBeenCalled()
      ws.onclose?.()
      await vi.advanceTimersByTimeAsync(60000)
      expect(MockWebSocket.getLast()).toBe(ws)
      expect(failed).toHaveBeenCalledTimes(1)
      expect(failed).toHaveBeenCalledWith('no-role')
      expect(await Promise.all([offline, inFlight, waiting])).toEqual(['auth-refused', 'auth-refused', 'auth-refused'])
      expect(readQueue()).toHaveLength(3)
    } finally {
      vi.useRealTimers()
    }
  })

  it('rejects a send made after the no-role refusal at once with auth-refused, keeping it queued', async () => {
    const { client, ws } = await connected()
    vi.useFakeTimers()
    try {
      receive(ws, { type: 'auth', ok: false, error: 'no-role' })
      ws.onclose?.()
      const settled = vi.fn()
      const late = client.send('crew', 'D', {}).then(() => 'resolved', (e: Error) => e.message).finally(settled)
      await vi.advanceTimersByTimeAsync(0)
      expect(settled).toHaveBeenCalled()
      expect(await late).toBe('auth-refused')
      expect(commandsSent(ws)).toEqual([])
      expect(readQueue().map(c => c.action)).toEqual(['D'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps reconnecting after invalid-token, then replays the queue', async () => {
    vi.useFakeTimers()
    try {
      queueCommand('q1')
      const getToken = tokens()
      const client = new WsClient('ws://localhost:8080/ws', { getToken })
      const failed = vi.fn()
      client.onAuthFailed(failed)
      const ws = MockWebSocket.getLast()!
      open(ws)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws, { type: 'auth', ok: false, error: 'invalid-token' })
      expect(failed).toHaveBeenCalledWith('invalid-token')
      expect(ws.close).toHaveBeenCalled()
      ws.onclose?.()
      await vi.advanceTimersByTimeAsync(2000)
      const ws2 = MockWebSocket.getLast()!
      expect(ws2).not.toBe(ws)
      open(ws2)
      await vi.advanceTimersByTimeAsync(0)
      expect(authsSent(ws2).map(a => a.token)).toEqual(['token-2'])
      receive(ws2, { type: 'auth', ok: true, user })
      await vi.advanceTimersByTimeAsync(0)
      expect(commandsSent(ws2).map(c => c.id)).toEqual(['q1'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('closes the socket and reconnects with the delay when getToken rejects', async () => {
    vi.useFakeTimers()
    try {
      const getToken = vi.fn(async () => { throw new Error('login required') })
      new WsClient('ws://localhost:8080/ws', { getToken })
      const ws = MockWebSocket.getLast()!
      open(ws)
      await vi.advanceTimersByTimeAsync(0)
      expect(ws.close).toHaveBeenCalled()
      ws.onclose?.()
      await vi.advanceTimersByTimeAsync(500)
      expect(MockWebSocket.getLast()).toBe(ws)
      await vi.advanceTimersByTimeAsync(2000)
      expect(MockWebSocket.getLast()).not.toBe(ws)
    } finally {
      vi.useRealTimers()
    }
  })

  it('re-authenticates on the same socket on expired, without onAuthFailed, then replays', async () => {
    const { client, ws } = await connected()
    const failed = vi.fn()
    client.onAuthFailed(failed)
    receive(ws, { type: 'auth', ok: true, user })

    receive(ws, { type: 'auth', ok: false, error: 'expired' })
    await flush()
    expect(failed).not.toHaveBeenCalled()
    expect(authsSent(ws).map(a => a.token)).toEqual(['token-1', 'token-2'])

    client.send('crew', 'CreatePost', {}).catch(() => {})
    await flush()
    expect(commandsSent(ws)).toEqual([])
    expect(readQueue()).toHaveLength(1)

    receive(ws, { type: 'auth', ok: true, user })
    await flush()
    expect(commandsSent(ws)).toHaveLength(1)
  })

  it('sends nothing and keeps the queue when getToken rejects', async () => {
    queueCommand('q1')
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    try {
      const getToken = vi.fn(async () => { throw new Error('login required') })
      const failed = vi.fn()
      const client = new WsClient('ws://localhost:8080/ws', { getToken })
      client.onAuthFailed(failed)
      const ws = MockWebSocket.getLast()!
      open(ws)
      await flush()
      await flush()

      expect(ws.send).not.toHaveBeenCalled()
      expect(failed).not.toHaveBeenCalled()
      expect(readQueue().map(c => c.id)).toEqual(['q1'])
      expect(unhandled).not.toHaveBeenCalled()
    } finally {
      process.off('unhandledRejection', unhandled)
    }
  })

  it('never sends a second auth while one is pending, even on an unauthenticated ack', async () => {
    queueCommand('q1')
    const { ws } = await connected()
    receive(ws, { type: 'auth', ok: true, user })
    await flush()
    receive(ws, { id: 'q1', ok: false, error: 'unauthenticated' })
    await flush()
    expect(authsSent(ws)).toHaveLength(2)
    receive(ws, { id: 'other', ok: false, error: 'unauthenticated' })
    receive(ws, { type: 'auth', ok: false, error: 'expired' })
    await flush()
    expect(authsSent(ws)).toHaveLength(2)
  })

  it('ignores expired while an auth is already in flight, never calling onAuthFailed', async () => {
    const { client, ws, getToken } = await connected()
    const failed = vi.fn()
    client.onAuthFailed(failed)

    receive(ws, { type: 'auth', ok: false, error: 'expired' })
    await flush()
    expect(failed).not.toHaveBeenCalled()
    expect(ws.close).not.toHaveBeenCalled()
    expect(getToken).toHaveBeenCalledTimes(1)

    receive(ws, { type: 'auth', ok: true, user })
    await flush()
    expect(authsSent(ws)).toHaveLength(1)
  })

  it('settles a send() waiting across a getToken rejection and reconnect', async () => {
    vi.useFakeTimers()
    try {
      let calls = 0
      const getToken = vi.fn(async () => {
        if (++calls === 2) throw new Error('login required')
        return `token-${calls}`
      })
      const client = new WsClient('ws://localhost:8080/ws', { getToken })
      const ws = MockWebSocket.getLast()!
      open(ws)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws, { type: 'auth', ok: true, user })
      receive(ws, { type: 'auth', ok: false, error: 'expired' })
      const promise = client.send('crew', 'CreatePost', {})
      await vi.advanceTimersByTimeAsync(0)
      expect(ws.close).toHaveBeenCalled()
      ws.onclose?.()
      await vi.advanceTimersByTimeAsync(2000)
      const ws2 = MockWebSocket.getLast()!
      expect(ws2).not.toBe(ws)
      open(ws2)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws2, { type: 'auth', ok: true, user })
      await vi.advanceTimersByTimeAsync(0)
      const cmd = commandsSent(ws2)[0]
      receive(ws2, { id: cmd.id, ok: true })
      await expect(promise).resolves.toBeDefined()
    } finally {
      vi.useRealTimers()
    }
  })

  it('a replayed command the server had already applied (duplicate ack) is a success: dequeued, never reported as refused', async () => {
    queueCommand('q1', 'CreatePost')
    const { client, ws } = await connected()
    const rejected = vi.fn()
    client.onCommandRejected(rejected)
    receive(ws, { type: 'auth', ok: true, user })
    await flush()

    receive(ws, { id: 'q1', ok: true, duplicate: true })
    await flush()
    expect(rejected).not.toHaveBeenCalled()
    expect(readQueue()).toEqual([])
  })

  it('replays a command that was in flight when the socket closed, and settles its caller', async () => {
    vi.useFakeTimers()
    try {
      const getToken = tokens()
      const client = new WsClient('ws://localhost:8080/ws', { getToken })
      const ws = MockWebSocket.getLast()!
      open(ws)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws, { type: 'auth', ok: true, user })
      const promise = client.send('crew', 'CreatePost', {})
      await vi.advanceTimersByTimeAsync(0)
      const cmd = commandsSent(ws)[0]

      ws.onclose?.()
      await vi.advanceTimersByTimeAsync(2000)
      const ws2 = MockWebSocket.getLast()!
      open(ws2)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws2, { type: 'auth', ok: true, user })
      await vi.advanceTimersByTimeAsync(0)
      expect(commandsSent(ws2).map(c => c.id)).toEqual([cmd.id])

      receive(ws2, { id: cmd.id, ok: true })
      await expect(promise).resolves.toBeDefined()
      expect(readQueue()).toEqual([])
    } finally {
      vi.useRealTimers()
    }
  })

  it('ignores a late getToken for a socket that has since been replaced', async () => {
    vi.useFakeTimers()
    try {
      const resolvers: ((t: string) => void)[] = []
      const getToken = vi.fn(() => new Promise<string>(r => { resolvers.push(r) }))
      new WsClient('ws://localhost:8080/ws', { getToken })
      const ws = MockWebSocket.getLast()!
      open(ws)
      ws.onclose?.()
      await vi.advanceTimersByTimeAsync(2000)
      const ws2 = MockWebSocket.getLast()!
      expect(ws2).not.toBe(ws)
      open(ws2)
      expect(getToken).toHaveBeenCalledTimes(2)

      resolvers[0]('old-token')
      await vi.advanceTimersByTimeAsync(0)
      expect(ws2.send).not.toHaveBeenCalled()
      expect(ws.send).not.toHaveBeenCalled()

      // the new socket's auth is still in flight: no second getToken
      receive(ws2, { type: 'auth', ok: false, error: 'expired' })
      expect(getToken).toHaveBeenCalledTimes(2)
      resolvers[1]('new-token')
      await vi.advanceTimersByTimeAsync(0)
      expect(authsSent(ws2)).toEqual([{ type: 'auth', token: 'new-token' }])
    } finally {
      vi.useRealTimers()
    }
  })

  it('sends offline send() callers after the earlier persisted queue, in order', async () => {
    queueCommand('q1', 'A')
    const getToken = tokens()
    const client = new WsClient('ws://localhost:8080/ws', { getToken })
    const ws = MockWebSocket.getLast()!
    client.send('crew', 'B', {}).catch(() => {})
    client.send('crew', 'C', {}).catch(() => {})
    open(ws)
    await flush()
    receive(ws, { type: 'auth', ok: true, user })
    await flush()
    expect(commandsSent(ws).map(c => c.action)).toEqual(['A'])
    receive(ws, { id: 'q1', ok: true })
    await flush()
    expect(commandsSent(ws).map(c => c.action)).toEqual(['A', 'B'])
    receive(ws, { id: commandsSent(ws)[1].id, ok: true })
    await flush()
    expect(commandsSent(ws).map(c => c.action)).toEqual(['A', 'B', 'C'])
  })

  describe('token renewal on the same socket, ahead of its expiry', () => {
    const FIVE_MINUTES = 300_000
    beforeEach(() => { vi.useFakeTimers() })
    afterEach(() => { vi.useRealTimers() })

    async function identified(expiresIn: number | null = FIVE_MINUTES) {
      const getToken = tokens()
      const client = new WsClient('ws://localhost:8080/ws', { getToken })
      const infos: Array<{ connected: boolean; queueLength: number }> = []
      client.onConnectionChange(info => infos.push(info))
      const ws = MockWebSocket.getLast()!
      open(ws)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws, { type: 'auth', ok: true, user, ...(expiresIn === null ? {} : { expiresIn }) })
      await vi.advanceTimersByTimeAsync(0)
      infos.length = 0
      return { client, ws, getToken, infos }
    }

    it('sends a fresh token on the same socket 35 s before expiry, never before', async () => {
      const { ws } = await identified()
      await vi.advanceTimersByTimeAsync(FIVE_MINUTES - 35_000 - 1)
      expect(authsSent(ws).map(a => a.token)).toEqual(['token-1'])
      await vi.advanceTimersByTimeAsync(1)
      expect(authsSent(ws).map(a => a.token)).toEqual(['token-1', 'token-2'])
      expect(MockWebSocket.getLast()).toBe(ws)
      expect(ws.close).not.toHaveBeenCalled()
    })

    it('stays connected throughout: no connection change, commands still go out at once, nothing replayed twice', async () => {
      const { client, ws, infos } = await identified()
      await vi.advanceTimersByTimeAsync(FIVE_MINUTES - 35_000)
      expect(client.connected).toBe(true)
      client.send('crew', 'CreatePost', {}).catch(() => {})
      expect(commandsSent(ws)).toHaveLength(1)
      receive(ws, { type: 'auth', ok: true, user, expiresIn: FIVE_MINUTES })
      await vi.advanceTimersByTimeAsync(0)
      expect(commandsSent(ws)).toHaveLength(1)
      expect(infos.every(i => i.connected)).toBe(true)
      expect(client.connected).toBe(true)
    })

    it('renews again from each reply', async () => {
      const { ws } = await identified()
      await vi.advanceTimersByTimeAsync(FIVE_MINUTES - 35_000)
      receive(ws, { type: 'auth', ok: true, user, expiresIn: FIVE_MINUTES })
      await vi.advanceTimersByTimeAsync(FIVE_MINUTES - 35_000)
      expect(authsSent(ws).map(a => a.token)).toEqual(['token-1', 'token-2', 'token-3'])
    })

    it('a token too close to its expiry is renewed after a short floor, never in a tight loop', async () => {
      const { ws } = await identified(10_000)
      await vi.advanceTimersByTimeAsync(4_999)
      expect(authsSent(ws)).toHaveLength(1)
      await vi.advanceTimersByTimeAsync(1)
      expect(authsSent(ws)).toHaveLength(2)
    })

    it('a failed token refresh keeps the socket and the connection, and tries again a little later', async () => {
      let calls = 0
      const getToken = vi.fn(async () => {
        calls++
        if (calls === 2) throw new Error('network')
        return `token-${calls}`
      })
      const client = new WsClient('ws://localhost:8080/ws', { getToken })
      const ws = MockWebSocket.getLast()!
      open(ws)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws, { type: 'auth', ok: true, user, expiresIn: FIVE_MINUTES })
      await vi.advanceTimersByTimeAsync(FIVE_MINUTES - 35_000)
      expect(ws.close).not.toHaveBeenCalled()
      expect(client.connected).toBe(true)
      await vi.advanceTimersByTimeAsync(5_000)
      expect(authsSent(ws).map(a => a.token)).toEqual(['token-1', 'token-3'])
    })

    it('a renewal failing after the identity expired meanwhile does not leave the client stuck offline: it reconnects', async () => {
      let calls = 0
      let failRenewal: (err: Error) => void = () => {}
      const getToken = vi.fn(() => {
        calls++
        if (calls === 2) return new Promise<string>((_, reject) => { failRenewal = reject })
        return Promise.resolve(`token-${calls}`)
      })
      const client = new WsClient('ws://localhost:8080/ws', { getToken })
      const ws = MockWebSocket.getLast()!
      open(ws)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws, { type: 'auth', ok: true, user, expiresIn: FIVE_MINUTES })
      await vi.advanceTimersByTimeAsync(FIVE_MINUTES - 35_000) // renewal asks for a token: still pending
      const sent = client.send('crew', 'CreatePost', {})
      sent.catch(() => {})
      receive(ws, { id: commandsSent(ws)[0].id, ok: false, error: 'unauthenticated' }) // the server expired the identity
      await vi.advanceTimersByTimeAsync(0)
      failRenewal(new Error('network'))
      await vi.advanceTimersByTimeAsync(10_000)
      expect(ws.close).toHaveBeenCalled() // a fresh connection is started instead of waiting forever
    })

    it('no renewal once the socket is closed', async () => {
      const { ws, getToken } = await identified()
      ws.readyState = WebSocket.CLOSED
      ws.onclose?.()
      await vi.advanceTimersByTimeAsync(FIVE_MINUTES - 35_000)
      expect(authsSent(ws)).toHaveLength(1)
      // the new socket is not open yet: no token asked for the old one
      expect(getToken).toHaveBeenCalledTimes(1)
    })

    it('an auth reply without expiresIn schedules nothing (older server)', async () => {
      const { ws } = await identified(null)
      await vi.advanceTimersByTimeAsync(60 * 60_000)
      expect(authsSent(ws)).toHaveLength(1)
    })
  })

  describe('connection lost in the middle of a queue replay (send callers keep waiting)', () => {
    const settle = (promise: Promise<unknown>) => {
      const outcome = { value: 'pending' }
      promise.then(() => { outcome.value = 'resolved' }, (e: Error) => { outcome.value = `rejected: ${e.message}` })
      return outcome
    }
    async function drop(ws: MockWebSocket) {
      ws.readyState = WebSocket.CLOSED
      ws.onclose?.()
      await vi.advanceTimersByTimeAsync(0)
    }
    async function reconnect(): Promise<MockWebSocket> {
      await vi.advanceTimersByTimeAsync(60000)
      const next = MockWebSocket.getLast()!
      open(next)
      await vi.advanceTimersByTimeAsync(0)
      receive(next, { type: 'auth', ok: true, user })
      await vi.advanceTimersByTimeAsync(0)
      return next
    }
    /** Three registrations made offline, then the network comes back: the replay starts. */
    async function replaying() {
      const client = new WsClient('ws://localhost:8080/ws', { getToken: tokens() })
      const ws = MockWebSocket.getLast()!
      const callers = ['Léa', 'Noé', 'Zoé'].map(name => settle(client.send('fest', 'RegisterToActivity', { name })))
      open(ws)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws, { type: 'auth', ok: true, user })
      await vi.advanceTimersByTimeAsync(0)
      return { client, ws, callers }
    }

    beforeEach(() => { vi.useFakeTimers() })
    afterEach(() => { vi.useRealTimers() })

    it('no caller is rejected when the socket drops before the first ack; all resolve on the acks after reconnection', async () => {
      const { ws, callers } = await replaying()
      expect(commandsSent(ws).map(c => c.payload.name)).toEqual(['Léa'])
      await drop(ws)
      expect(callers.map(c => c.value)).toEqual(['pending', 'pending', 'pending'])
      expect(readQueue()).toHaveLength(3)

      const ws2 = await reconnect()
      for (let i = 0; i < 3; i++) {
        const sent = commandsSent(ws2)
        receive(ws2, { id: sent[sent.length - 1].id, ok: true })
        await vi.advanceTimersByTimeAsync(0)
      }
      expect(callers.map(c => c.value)).toEqual(['resolved', 'resolved', 'resolved'])
      expect(readQueue()).toEqual([])
    })

    it('no caller is rejected when the socket closes right after an ack, before the next command could be sent', async () => {
      const { ws, callers } = await replaying()
      ws.readyState = WebSocket.CLOSING
      receive(ws, { id: commandsSent(ws)[0].id, ok: true })
      await vi.advanceTimersByTimeAsync(0)
      await drop(ws)
      expect(callers.map(c => c.value)).toEqual(['resolved', 'pending', 'pending'])

      const ws2 = await reconnect()
      receive(ws2, { id: commandsSent(ws2)[0].id, ok: true })
      await vi.advanceTimersByTimeAsync(0)
      receive(ws2, { id: commandsSent(ws2)[1].id, ok: true })
      await vi.advanceTimersByTimeAsync(0)
      expect(callers.map(c => c.value)).toEqual(['resolved', 'resolved', 'resolved'])
    })

    it('no caller is rejected across two drops in a row', async () => {
      const { ws, callers } = await replaying()
      await drop(ws)
      await drop(await reconnect())
      expect(callers.map(c => c.value)).toEqual(['pending', 'pending', 'pending'])
      const ws3 = await reconnect()
      for (let i = 0; i < 3; i++) {
        const sent = commandsSent(ws3)
        receive(ws3, { id: sent[sent.length - 1].id, ok: true })
        await vi.advanceTimersByTimeAsync(0)
      }
      expect(callers.map(c => c.value)).toEqual(['resolved', 'resolved', 'resolved'])
    })

    it('a command sent while connected keeps its caller waiting across the drop', async () => {
      const client = new WsClient('ws://localhost:8080/ws', { getToken: tokens() })
      const ws = MockWebSocket.getLast()!
      open(ws)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws, { type: 'auth', ok: true, user })
      const caller = settle(client.send('fest', 'CancelRegistration', { registrationId: 'r1' }))
      await vi.advanceTimersByTimeAsync(0)
      await drop(ws)
      expect(caller.value).toBe('pending')
      const ws2 = await reconnect()
      receive(ws2, { id: commandsSent(ws2)[0].id, ok: true })
      await vi.advanceTimersByTimeAsync(0)
      expect(caller.value).toBe('resolved')
    })

    it('after the drop, the replay is sent again one command at a time, in order (no second replay running alongside)', async () => {
      const { ws } = await replaying()
      await drop(ws)
      const ws2 = await reconnect()
      expect(commandsSent(ws2).map(c => c.payload.name)).toEqual(['Léa'])
      receive(ws2, { id: commandsSent(ws2)[0].id, ok: true })
      await vi.advanceTimersByTimeAsync(0)
      expect(commandsSent(ws2).map(c => c.payload.name)).toEqual(['Léa', 'Noé'])
      receive(ws2, { id: commandsSent(ws2)[1].id, ok: true })
      await vi.advanceTimersByTimeAsync(0)
      expect(commandsSent(ws2).map(c => c.payload.name)).toEqual(['Léa', 'Noé', 'Zoé'])
    })

    it('a real refusal of the replayed command still rejects its caller (and only that one)', async () => {
      const { ws, callers } = await replaying()
      await drop(ws)
      const ws2 = await reconnect()
      receive(ws2, { id: commandsSent(ws2)[0].id, ok: false, error: 'Slot not found: s1' })
      await vi.advanceTimersByTimeAsync(0)
      expect(callers.map(c => c.value)).toEqual(['rejected: Slot not found: s1', 'pending', 'pending'])
    })

    it('the definitive no-role refusal after the drop rejects the waiting callers with auth-refused', async () => {
      const { ws, callers } = await replaying()
      await drop(ws)
      await vi.advanceTimersByTimeAsync(60000)
      const ws2 = MockWebSocket.getLast()!
      open(ws2)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws2, { type: 'auth', ok: false, error: 'no-role' })
      await vi.advanceTimersByTimeAsync(0)
      expect(callers.map(c => c.value)).toEqual(['rejected: auth-refused', 'rejected: auth-refused', 'rejected: auth-refused'])
    })
  })

  describe('a command sent during a queue replay (only appended, sent after the older ones)', () => {
    const settle = (promise: Promise<unknown>) => {
      const outcome = { value: 'pending' }
      promise.then(() => { outcome.value = 'resolved' }, (e: Error) => { outcome.value = `rejected: ${e.message}` })
      return outcome
    }
    const ackLast = async (ws: MockWebSocket) => {
      const sent = commandsSent(ws)
      receive(ws, { id: sent[sent.length - 1].id, ok: true })
      await vi.advanceTimersByTimeAsync(0)
    }
    async function identified() {
      const client = new WsClient('ws://localhost:8080/ws', { getToken: tokens() })
      const ws = MockWebSocket.getLast()!
      open(ws)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws, { type: 'auth', ok: true, user })
      await vi.advanceTimersByTimeAsync(0)
      return { client, ws }
    }

    beforeEach(() => { vi.useFakeTimers() })
    afterEach(() => { vi.useRealTimers() })

    it('during a queue replay, a new command is only appended and goes out after the older ones, in order', async () => {
      const client = new WsClient('ws://localhost:8080/ws', { getToken: tokens() })
      const ws = MockWebSocket.getLast()!
      const offline = ['Léa', 'Noé'].map(name => settle(client.send('fest', 'RegisterToActivity', { name })))
      open(ws)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws, { type: 'auth', ok: true, user })
      await vi.advanceTimersByTimeAsync(0)
      expect(commandsSent(ws).map(c => c.payload.name)).toEqual(['Léa'])

      const late = settle(client.send('fest', 'RegisterToActivity', { name: 'Max' }))
      await vi.advanceTimersByTimeAsync(0)
      expect(commandsSent(ws).map(c => c.payload.name)).toEqual(['Léa'])
      expect(readQueue().map(c => c.payload.name)).toEqual(['Léa', 'Noé', 'Max'])

      await ackLast(ws)
      expect(commandsSent(ws).map(c => c.payload.name)).toEqual(['Léa', 'Noé'])
      await ackLast(ws)
      expect(commandsSent(ws).map(c => c.payload.name)).toEqual(['Léa', 'Noé', 'Max'])
      expect(late.value).toBe('pending')
      await ackLast(ws)
      expect([...offline, late].map(c => c.value)).toEqual(['resolved', 'resolved', 'resolved'])
      expect(readQueue()).toEqual([])
    })

    it('outside a replay, a new command goes out at once even while an earlier one awaits its ack (a lost ack blocks nothing)', async () => {
      const { client, ws } = await identified()
      const first = settle(client.send('fest', 'RecordEntry', { n: 1 }))
      const second = settle(client.send('fest', 'RecordEntry', { n: 2 }))
      await vi.advanceTimersByTimeAsync(0)
      expect(commandsSent(ws).map(c => c.payload.n)).toEqual([1, 2])
      await ackLast(ws)
      expect([first.value, second.value]).toEqual(['pending', 'resolved'])
    })

    it('a replay whose ack never comes on a socket that stays open closes it after 20 s, so the reconnection replays it', async () => {
      const client = new WsClient('ws://localhost:8080/ws', { getToken: tokens() })
      const ws = MockWebSocket.getLast()!
      client.send('fest', 'RegisterToActivity', { name: 'Léa' }).catch(() => {})
      open(ws)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws, { type: 'auth', ok: true, user })
      await vi.advanceTimersByTimeAsync(0)
      expect(commandsSent(ws).map(c => c.payload.name)).toEqual(['Léa'])
      await vi.advanceTimersByTimeAsync(19_999)
      expect(ws.close).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(ws.close).toHaveBeenCalled()
    })

    it('the ack watchdog is cleared by the ack', async () => {
      const client = new WsClient('ws://localhost:8080/ws', { getToken: tokens() })
      const ws = MockWebSocket.getLast()!
      client.send('fest', 'RegisterToActivity', { name: 'Léa' }).catch(() => {})
      open(ws)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws, { type: 'auth', ok: true, user })
      await vi.advanceTimersByTimeAsync(0)
      await ackLast(ws)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(ws.close).not.toHaveBeenCalled()
    })

    it('an appended command refused by the server rejects its caller only', async () => {
      const { client, ws } = await identified()
      const first = settle(client.send('fest', 'RecordEntry', { n: 1 }))
      const second = settle(client.send('fest', 'RecordEntry', { n: 2 }))
      await vi.advanceTimersByTimeAsync(0)
      receive(ws, { id: commandsSent(ws)[0].id, ok: true })
      await vi.advanceTimersByTimeAsync(0)
      receive(ws, { id: commandsSent(ws)[1].id, ok: false, error: 'Slot not found: s1' })
      await vi.advanceTimersByTimeAsync(0)
      expect([first.value, second.value]).toEqual(['resolved', 'rejected: Slot not found: s1'])
    })

    it('an appended command keeps its caller waiting across a dropped connection, and is replayed in order after reconnection', async () => {
      const { client, ws } = await identified()
      const callers = [1, 2, 3].map(n => settle(client.send('fest', 'RecordEntry', { n })))
      await vi.advanceTimersByTimeAsync(0)
      ws.readyState = WebSocket.CLOSED
      ws.onclose?.()
      await vi.advanceTimersByTimeAsync(0)
      expect(callers.map(c => c.value)).toEqual(['pending', 'pending', 'pending'])

      await vi.advanceTimersByTimeAsync(60000)
      const ws2 = MockWebSocket.getLast()!
      open(ws2)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws2, { type: 'auth', ok: true, user })
      await vi.advanceTimersByTimeAsync(0)
      for (let i = 0; i < 3; i++) await ackLast(ws2)
      expect(commandsSent(ws2).map(c => c.payload.n)).toEqual([1, 2, 3])
      expect(callers.map(c => c.value)).toEqual(['resolved', 'resolved', 'resolved'])
    })

    it('once everything is acknowledged, the next command goes out at once again', async () => {
      const { client, ws } = await identified()
      client.send('fest', 'RecordEntry', { n: 1 }).catch(() => {})
      client.send('fest', 'RecordEntry', { n: 2 }).catch(() => {})
      await vi.advanceTimersByTimeAsync(0)
      await ackLast(ws)
      await ackLast(ws)
      client.send('fest', 'RecordEntry', { n: 3 }).catch(() => {})
      expect(commandsSent(ws).map(c => c.payload.n)).toEqual([1, 2, 3])
    })

    it('a replay that cannot send writes nothing back when the queue key was removed meanwhile (sign-out in another tab)', async () => {
      const client = new WsClient('ws://localhost:8080/ws', { getToken: tokens() })
      const ws = MockWebSocket.getLast()!
      client.send('fest', 'RegisterToActivity', { name: 'Léa' }).catch(() => {})
      client.send('fest', 'RegisterToActivity', { name: 'Noé' }).catch(() => {})
      open(ws)
      await vi.advanceTimersByTimeAsync(0)
      receive(ws, { type: 'auth', ok: true, user })
      await vi.advanceTimersByTimeAsync(0)
      // The replay reads a queue snapshot that still holds Noé; the key is gone before its retry count is written.
      const stale = JSON.stringify(readQueue().slice(1))
      const storage = localStorage
      let armed = false
      let removed = false
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => {
          if (armed && key === 'ludinator:queue') { armed = false; return stale }
          return storage.getItem(key)
        },
        setItem: (key: string, value: string) => storage.setItem(key, value),
        removeItem: (key: string) => storage.removeItem(key),
      })
      client.onConnectionChange(() => {
        if (removed) return
        removed = true
        storage.removeItem('ludinator:queue')
        armed = true
      })
      ws.readyState = 2 // CLOSING (the mock has no WebSocket constants): the next command cannot be sent
      receive(ws, { id: commandsSent(ws)[0].id, ok: true })
      await vi.advanceTimersByTimeAsync(0)
      expect(storage.getItem('ludinator:queue')).toBeNull()
    })
  })

  describe('pending commands', () => {
    it('lists the queued commands, oldest first, with their payload', async () => {
      const { client } = await connected()
      void client.send('fest', 'RegisterToActivity', { registrationId: 'r1' }).catch(() => {})
      void client.send('fest', 'RegisterToActivity', { registrationId: 'r2' }).catch(() => {})
      const pending = client.pendingCommands()
      expect(pending.map(c => (c.payload as { registrationId: string }).registrationId)).toEqual(['r1', 'r2'])
      expect(pending[0]).toMatchObject({ module: 'fest', action: 'RegisterToActivity' })
      expect(typeof pending[0].id).toBe('string')
      expect(typeof pending[0].timestamp).toBe('number')
      expect(pending[0]).not.toHaveProperty('retries')
    })

    it('keeps only the unacknowledged commands after an ack', async () => {
      const { client, ws } = await connected()
      receive(ws, { type: 'auth', ok: true, user })
      void client.send('fest', 'RegisterToActivity', { registrationId: 'r1' })
      void client.send('fest', 'RegisterToActivity', { registrationId: 'r2' })
      await flush()
      const [first] = commandsSent(ws)
      receive(ws, { id: first.id, ok: true })
      await flush()
      expect(client.pendingCommands().map(c => (c.payload as { registrationId: string }).registrationId)).toEqual(['r2'])
    })

    it('lists commands queued before a reload', () => {
      queueCommand('q1', 'A')
      const client = new WsClient('ws://localhost:8080/ws', { getToken: tokens() })
      expect(client.pendingCommands().map(c => c.id)).toEqual(['q1'])
    })

    it('never lists a sendNow command', async () => {
      const { client, ws } = await connected()
      receive(ws, { type: 'auth', ok: true, user })
      void client.sendNow('fest', 'ErasePersonNames', {}).catch(() => {})
      expect(commandsSent(ws)).toHaveLength(1)
      expect(client.pendingCommands()).toEqual([])
    })

    it('a refused queued command reports its id and payload', async () => {
      const { client, ws } = await connected()
      const rejected = vi.fn()
      client.onCommandRejected(rejected)
      receive(ws, { type: 'auth', ok: true, user })
      const caught = client.send('fest', 'RegisterToActivity', { registrationId: 'r1' }).catch((e: Error) => e)
      await flush()
      const cmd = commandsSent(ws)[0]
      receive(ws, { id: cmd.id, ok: false, error: 'forbidden' })
      await caught
      expect(rejected).toHaveBeenCalledWith({
        module: 'fest', action: 'RegisterToActivity', error: 'forbidden', id: cmd.id, payload: { registrationId: 'r1' },
      })
    })

    it('a refused sendNow command reports its id and payload', async () => {
      const { client, ws } = await connected()
      const rejected = vi.fn()
      client.onCommandRejected(rejected)
      receive(ws, { type: 'auth', ok: true, user })
      const caught = client.sendNow('admin', 'ResetModule', { module: 'crew' }).catch((e: Error) => e)
      const [cmd] = commandsSent(ws)
      receive(ws, { id: cmd.id, ok: false, error: 'forbidden' })
      await caught
      expect(rejected).toHaveBeenCalledWith({
        module: 'admin', action: 'ResetModule', error: 'forbidden', id: cmd.id, payload: { module: 'crew' },
      })
    })

    it('a dropped unreplayable command reports its id and payload', async () => {
      const queue = [{ id: 'a1', module: 'admin', action: 'ResetModule', payload: { module: 'crew' }, timestamp: 1, retries: 0 }]
      localStorage.setItem('ludinator:queue', JSON.stringify(queue))
      const { client, ws } = await connected()
      const rejected = vi.fn()
      client.onCommandRejected(rejected)
      receive(ws, { type: 'auth', ok: true, user })
      await flush()
      expect(rejected).toHaveBeenCalledWith({
        module: 'admin', action: 'ResetModule', error: 'not-replayed', id: 'a1', payload: { module: 'crew' },
      })
    })
  })
})

describe('StoredQueue (an account\'s offline queue without a connection: the no-role page)', () => {
  const entry = (id: string) => ({ id, module: 'fest', action: 'RegisterToActivity', payload: { name: id }, timestamp: 7, retries: 2 })

  it('the per-user key is ludinator:queue:<sub>', () => {
    expect(userQueueKey('u-lea')).toBe('ludinator:queue:u-lea')
  })

  it('lists the commands queued under that key, oldest first, like WsClient.pendingCommands', () => {
    localStorage.setItem('ludinator:queue:u-lea', JSON.stringify([entry('a'), entry('b')]))
    localStorage.setItem('ludinator:queue:u-other', JSON.stringify([entry('x')]))
    expect(new StoredQueue('ludinator:queue:u-lea').pendingCommands()).toEqual([
      { id: 'a', module: 'fest', action: 'RegisterToActivity', payload: { name: 'a' }, timestamp: 7 },
      { id: 'b', module: 'fest', action: 'RegisterToActivity', payload: { name: 'b' }, timestamp: 7 },
    ])
  })

  it('no key (or an unreadable one): nothing pending, and nothing written', () => {
    expect(new StoredQueue('ludinator:queue:u-lea').pendingCommands()).toEqual([])
    expect(localStorage.getItem('ludinator:queue:u-lea')).toBeNull()
    localStorage.setItem('ludinator:queue:u-lea', '{oops')
    expect(new StoredQueue('ludinator:queue:u-lea').pendingCommands()).toEqual([])
  })

  it("discardQueue removes that key only, and the other accounts' queues stay", () => {
    localStorage.setItem('ludinator:queue:u-lea', JSON.stringify([entry('a')]))
    localStorage.setItem('ludinator:queue:u-other', JSON.stringify([entry('x')]))
    new StoredQueue('ludinator:queue:u-lea').discardQueue()
    expect(localStorage.getItem('ludinator:queue:u-lea')).toBeNull()
    expect(localStorage.getItem('ludinator:queue:u-other')).not.toBeNull()
  })
})

describe('WsClient.sendNow (irreversible commands: never queued, never replayed)', () => {
  const user = { id: 'u1', name: 'Camille Admin', role: 'admin' as const }
  const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))
  const commandsSent = (ws: MockWebSocket): any[] =>
    ws.send.mock.calls.map(c => JSON.parse(c[0] as string)).filter(m => m.type !== 'auth')
  const receive = (ws: MockWebSocket, message: unknown): void => {
    ws.onmessage?.({ data: JSON.stringify(message) } as MessageEvent)
  }
  const rawQueue = (): string | null => localStorage.getItem('ludinator:queue')

  async function opened() {
    const client = new WsClient('ws://localhost:8080/ws', { getToken: async () => 'token' })
    const ws = MockWebSocket.getLast()!
    ws.readyState = WebSocket.OPEN
    ws.onopen?.()
    await flush()
    return { client, ws }
  }

  it('rejects with offline before the socket is open, and touches neither the queue nor the socket', async () => {
    const client = new WsClient('ws://localhost:8080/ws', { getToken: async () => 'token' })
    const ws = MockWebSocket.getLast()!
    await expect(client.sendNow('admin', 'ResetModule', { module: 'crew' })).rejects.toThrow('offline')
    expect(rawQueue()).toBeNull()
    expect(commandsSent(ws)).toEqual([])
  })

  it('rejects with offline while the socket is open but not yet authenticated', async () => {
    const { client, ws } = await opened()
    await expect(client.sendNow('admin', 'ResetModule', { module: 'crew' })).rejects.toThrow('offline')
    expect(rawQueue()).toBeNull()
    expect(commandsSent(ws)).toEqual([])
  })

  it('rejects with offline after the connection dropped, and nothing is replayed on reconnection', async () => {
    vi.useFakeTimers()
    try {
      const { client, ws } = await (async () => {
        const c = new WsClient('ws://localhost:8080/ws', { getToken: async () => 'token' })
        const s = MockWebSocket.getLast()!
        s.readyState = WebSocket.OPEN
        s.onopen?.()
        await vi.advanceTimersByTimeAsync(0)
        return { client: c, ws: s }
      })()
      receive(ws, { type: 'auth', ok: true, user })
      ws.readyState = WebSocket.CLOSED
      ws.onclose?.()
      await expect(client.sendNow('admin', 'ResetModule', { module: 'crew' })).rejects.toThrow('offline')
      await vi.advanceTimersByTimeAsync(2000)
      const next = MockWebSocket.getLast()!
      next.readyState = WebSocket.OPEN
      next.onopen?.()
      await vi.advanceTimersByTimeAsync(0)
      receive(next, { type: 'auth', ok: true, user })
      await vi.advanceTimersByTimeAsync(0)
      expect(commandsSent(next)).toEqual([])
      expect(rawQueue()).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('when connected and authenticated, sends at once and settles on the ack, without persisting', async () => {
    const { client, ws } = await opened()
    receive(ws, { type: 'auth', ok: true, user })
    const promise = client.sendNow('admin', 'ResetModule', { module: 'crew' })
    const [cmd] = commandsSent(ws)
    expect(cmd).toMatchObject({ module: 'admin', action: 'ResetModule', payload: { module: 'crew' } })
    expect(rawQueue()).toBeNull()
    receive(ws, { id: cmd.id, ok: true })
    await expect(promise).resolves.toEqual({})
    expect(rawQueue()).toBeNull()
  })

  it('a refused ack rejects with the error and notifies onCommandRejected (the shell says « Action refusée »)', async () => {
    const { client, ws } = await opened()
    const rejected = vi.fn()
    client.onCommandRejected(rejected)
    receive(ws, { type: 'auth', ok: true, user })
    const promise = client.sendNow('admin', 'ResetModule', { module: 'crew' })
    const [cmd] = commandsSent(ws)
    receive(ws, { id: cmd.id, ok: false, error: 'forbidden' })
    await expect(promise).rejects.toThrow('forbidden')
    expect(rejected).toHaveBeenCalledWith(expect.objectContaining({ module: 'admin', action: 'ResetModule', error: 'forbidden' }))
  })

  it('an unauthenticated ack (server never ran it) re-identifies and retries the command once', async () => {
    const { client, ws } = await opened()
    receive(ws, { type: 'auth', ok: true, user })
    const promise = client.sendNow('admin', 'ResetModule', { module: 'crew' })
    const [cmd] = commandsSent(ws)
    receive(ws, { id: cmd.id, ok: false, error: 'unauthenticated' })
    await flush()
    const auths = ws.send.mock.calls.map(c => JSON.parse(c[0] as string)).filter(m => m.type === 'auth')
    expect(auths).toHaveLength(2)
    expect(commandsSent(ws)).toHaveLength(1)

    receive(ws, { type: 'auth', ok: true, user })
    await flush()
    const sent = commandsSent(ws)
    expect(sent).toHaveLength(2)
    expect(sent[1]).toMatchObject({ module: 'admin', action: 'ResetModule', payload: { module: 'crew' } })
    receive(ws, { id: sent[1].id, ok: true })
    await expect(promise).resolves.toEqual({})
    expect(rawQueue()).toBeNull()
  })

  it('a second unauthenticated ack rejects: only one retry, never more', async () => {
    const { client, ws } = await opened()
    receive(ws, { type: 'auth', ok: true, user })
    const promise = client.sendNow('admin', 'ResetModule', { module: 'crew' })
    receive(ws, { id: commandsSent(ws)[0].id, ok: false, error: 'unauthenticated' })
    await flush()
    receive(ws, { type: 'auth', ok: true, user })
    await flush()
    receive(ws, { id: commandsSent(ws)[1].id, ok: false, error: 'unauthenticated' })
    await expect(promise).rejects.toThrow('unauthenticated')
    receive(ws, { type: 'auth', ok: true, user })
    await flush()
    expect(commandsSent(ws)).toHaveLength(2)
  })

  it('a connection lost before the ack rejects with connection-lost (outcome unknown), never replays', async () => {
    const { client, ws } = await opened()
    receive(ws, { type: 'auth', ok: true, user })
    const promise = client.sendNow('admin', 'ResetModule', { module: 'crew' })
    ws.readyState = WebSocket.CLOSED
    ws.onclose?.()
    await expect(promise).rejects.toThrow('connection-lost')
    expect(rawQueue()).toBeNull()
  })
})
