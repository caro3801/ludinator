import { vi } from 'vitest'
import { WsClient } from '../WsClient'

/** Test double of the browser WebSocket, driven by hand: open, receive, drop. Tests only. */
export class FakeSocket {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSING = 2
  static readonly CLOSED = 3
  static instances: FakeSocket[] = []
  onopen: (() => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  onmessage: ((msg: { data: string }) => void) | null = null
  readyState = FakeSocket.CONNECTING
  send = vi.fn()
  close = vi.fn()

  constructor(public url: string) {
    FakeSocket.instances.push(this)
  }

  static last(): FakeSocket {
    return FakeSocket.instances[FakeSocket.instances.length - 1]
  }

  /** Commands sent on this socket (auth messages left out). */
  commands(): Array<{ id: string; module: string; action: string; payload: Record<string, unknown> }> {
    return this.send.mock.calls.map(c => JSON.parse(c[0] as string)).filter(m => m.type !== 'auth')
  }

  receive(message: unknown): void {
    this.onmessage?.({ data: JSON.stringify(message) })
  }

  open(): void {
    this.readyState = FakeSocket.OPEN
    this.onopen?.()
  }

  drop(): void {
    this.readyState = FakeSocket.CLOSED
    this.onclose?.()
  }
}

const USER = { id: 'u-lea', name: 'Léa Martin', role: 'admin' as const }

/**
 * A real WsClient over FakeSocket, with fake timers: `identify()` opens the current socket and
 * acknowledges its auth; `reconnect()` waits for the reconnection delay, then identifies the new socket.
 * Call `vi.stubGlobal('WebSocket', FakeSocket)` and `vi.useFakeTimers()` first.
 */
export function fakeConnection(queueKey = 'ludinator:queue:u-lea') {
  FakeSocket.instances = []
  const client = new WsClient('ws://localhost/ws', { getToken: async () => 'token', queueKey })
  const identify = async (): Promise<FakeSocket> => {
    const ws = FakeSocket.last()
    ws.open()
    await vi.advanceTimersByTimeAsync(0)
    ws.receive({ type: 'auth', ok: true, user: USER })
    await vi.advanceTimersByTimeAsync(0)
    return ws
  }
  const reconnect = async (): Promise<FakeSocket> => {
    await vi.advanceTimersByTimeAsync(60_000)
    return identify()
  }
  return { client, identify, reconnect }
}
