import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { EventStore } from '../EventStore'
import { CommandDispatcher } from '../CommandDispatcher'
import { ServerWebSocket, Server } from 'bun'

describe('Fest integration', () => {
  let store: EventStore
  let dispatcher: CommandDispatcher
  let server: Server<unknown>
  let ws1: WebSocket
  let ws2: WebSocket

  beforeAll(async () => {
    store = new EventStore(':memory:')
    // Slots only sit on festival days: 2026-07-04 is a samedi.
    store.append({ id: 'days', module: 'crew', type: 'EditionDaysSet', aggregateId: null, payload: { dates: ['2026-07-04'] }, occurredAt: '2024-01-01T00:00:00.000Z' })
    dispatcher = new CommandDispatcher(store)
    const clients = new Set<ServerWebSocket<unknown>>()

    server = Bun.serve<unknown>({
      port: 0,
      fetch(req: globalThis.Request, server: any) { if (server.upgrade(req)) return },
      websocket: {
        async open(ws: ServerWebSocket<unknown>) {
          clients.add(ws)
          const snapshots = dispatcher.snapshots()
          for (const { module, data } of snapshots)
            ws.send(JSON.stringify({ type: 'state', module, data }))
        },
        async message(ws: ServerWebSocket<unknown>, raw: string) {
          await dispatcher.handle(ws, JSON.parse(raw), clients, { id: 'admin-1', role: 'admin' })
        },
        close(ws: ServerWebSocket<unknown>) { clients.delete(ws) },
      },
    })

    const url = `ws://localhost:${server.port}`
    ws1 = new WebSocket(url)
    ws2 = new WebSocket(url)
    await Promise.all([
      new Promise(r => { ws1.onopen = r }),
      new Promise(r => { ws2.onopen = r }),
    ])
  })

  afterAll(() => {
    ws1.close()
    ws2.close()
    server.stop()
  })

  it('sends initial fest snapshot on connection', async () => {
    const ws3 = new WebSocket(`ws://localhost:${server.port}`)
    const snapshot = await new Promise<{ activities: unknown[], entries: unknown[] }>(resolve => {
      ws3.onmessage = ({ data }) => {
        const msg = JSON.parse(data as string)
        if (msg.type === 'state' && msg.module === 'fest') resolve(msg.data)
      }
    })
    expect(snapshot.activities).toEqual([])
    expect(snapshot.entries).toEqual([])
    expect(snapshot).not.toHaveProperty('entryLog')
    ws3.close()
  })

  it('creates an activity and broadcasts to all clients', async () => {
    const promise1 = new Promise<{ activities: { name: string, location: string }[] }>(resolve => {
      ws1.addEventListener('message', ({ data }) => {
        const msg = JSON.parse(data as string)
        if (msg.type === 'state' && msg.module === 'fest' && msg.data.activities.length > 0) resolve(msg.data)
      })
    })
    const promise2 = new Promise<{ activities: { name: string, location: string }[] }>(resolve => {
      ws2.addEventListener('message', ({ data }) => {
        const msg = JSON.parse(data as string)
        if (msg.type === 'state' && msg.module === 'fest' && msg.data.activities.length > 0) resolve(msg.data)
      })
    })

    ws1.send(JSON.stringify({ id: 'cmd-1', module: 'fest', action: 'CreateActivity', payload: { name: 'Escape Game', location: 'Salle A' } }))

    const [state1, state2] = await Promise.all([promise1, promise2])
    expect(state1.activities[0].name).toBe('Escape Game')
    expect(state2.activities[0].name).toBe('Escape Game')
  })

  it('full activity flow: create, add slot, register', async () => {
    const slotStatePromise = new Promise<{ activities: { slots: unknown[] }[] }>(resolve => {
      ws1.addEventListener('message', ({ data }) => {
        const msg = JSON.parse(data as string)
        if (msg.type === 'state' && msg.module === 'fest' && msg.data.activities[0]?.slots?.length > 0) resolve(msg.data)
      })
    })
    const state = dispatcher.snapshots().find(s => s.module === 'fest')!.data as { activities: { id: string }[] }
    const activityId = state.activities[0].id
    ws1.send(JSON.stringify({ id: 'cmd-2', module: 'fest', action: 'AddSlotToActivity', payload: { activityId, day: 'samedi', startTime: '10:00', endTime: '12:00' } }))
    await slotStatePromise

    const state1 = dispatcher.snapshots().find(s => s.module === 'fest')!.data as { activities: { slots: { id: string }[] }[] }
    const slotId = state1.activities[0].slots[0].id

    const regStatePromise = new Promise<{ activities: { slots: { registrations: { personName: string }[] }[] }[] }>(resolve => {
      ws1.addEventListener('message', ({ data }) => {
        const msg = JSON.parse(data as string)
        if (msg.type === 'state' && msg.module === 'fest' && msg.data.activities[0]?.slots[0]?.registrations?.length > 0) resolve(msg.data)
      })
    })
    ws1.send(JSON.stringify({ id: 'cmd-3', module: 'fest', action: 'RegisterToActivity', payload: { activityId, slotId, registrationId: 'reg-alice', personName: 'Alice' } }))
    const finalState = await regStatePromise

    expect(finalState.activities[0].slots[0].registrations[0].personName).toBe('Alice')
  })

  it('two clients take the last place: the second one to arrive is waitlisted, rank 1', async () => {
    type Reg = { id: string; waitlisted: boolean; rank: number | null; personName: string | null }
    type Slot = { id: string; window: { startTime: string }; registrations: Reg[] }
    const waitFor = <T>(ws: WebSocket, pick: (msg: any) => T | undefined): Promise<T> => new Promise(resolve => {
      const listener = ({ data }: MessageEvent): void => {
        const found = pick(JSON.parse(data as string))
        if (found !== undefined) { ws.removeEventListener('message', listener); resolve(found) }
      }
      ws.addEventListener('message', listener)
    })
    const lastPlaceSlot = (msg: any): Slot | undefined =>
      msg.type === 'state' && msg.module === 'fest' ? (msg.data.activities[0]?.slots as Slot[]).find(s => s.window.startTime === '15:00') : undefined

    const activityId = (dispatcher.snapshots().find(s => s.module === 'fest')!.data as { activities: { id: string }[] }).activities[0].id
    const slotAdded = waitFor(ws1, lastPlaceSlot)
    ws1.send(JSON.stringify({ id: 'cmd-last-1', module: 'fest', action: 'AddSlotToActivity', payload: { activityId, day: 'samedi', startTime: '15:00', endTime: '17:00', max: 1 } }))
    const slotId = (await slotAdded).id

    const firstAck = waitFor(ws1, msg => msg.id === 'cmd-last-2' ? msg : undefined)
    ws1.send(JSON.stringify({ id: 'cmd-last-2', module: 'fest', action: 'RegisterToActivity', payload: { activityId, slotId, registrationId: 'reg-lea', personName: 'Léa' } }))
    expect((await firstAck).ok).toBe(true)

    const bothSeen = waitFor(ws1, msg => { const slot = lastPlaceSlot(msg); return slot && slot.registrations.length === 2 ? slot : undefined })
    ws2.send(JSON.stringify({ id: 'cmd-last-3', module: 'fest', action: 'RegisterToActivity', payload: { activityId, slotId, registrationId: 'reg-tom', personName: 'Tom' } }))
    const slot = await bothSeen

    expect(slot.registrations).toEqual([
      { id: 'reg-lea', waitlisted: false, rank: null, promotedAt: null, personName: 'Léa' },
      { id: 'reg-tom', waitlisted: true, rank: 1, promotedAt: null, personName: 'Tom' },
    ])
  })

  it('validation error returns ok:false ack', async () => {
    const ackPromise = new Promise<{ ok: boolean, error?: string }>(resolve => {
      ws1.addEventListener('message', ({ data }) => {
        const msg = JSON.parse(data as string)
        if (msg.id === 'cmd-err') resolve(msg)
      })
    })
    ws1.send(JSON.stringify({ id: 'cmd-err', module: 'fest', action: 'CreateActivity', payload: { name: '' } }))
    const ack = await ackPromise

    expect(ack.ok).toBe(false)
    expect(ack.error).toBeDefined()
  })
})

describe('Fest integration: entry counter through the dispatcher', () => {
  const STAFF = { id: 'staff-1', role: 'staff' } as const
  let store: EventStore
  let dispatcher: CommandDispatcher
  let sent: { id: string; ok: boolean; duplicate?: boolean; error?: string }[]
  const ws = { send: (m: string) => { sent.push(JSON.parse(m)) } }
  const entries = () => (dispatcher.snapshots().find(s => s.module === 'fest')!.data as { entries: { id: string }[] }).entries
  const recordEntry = (id: string, entryId: string, recordedAt: number) =>
    dispatcher.handle(ws, { id, module: 'fest', action: 'RecordEntry', payload: { entryId, adults: 2, children: 1, recordedAt } }, [], STAFF)

  beforeEach(() => {
    store = new EventStore(':memory:')
    dispatcher = new CommandDispatcher(store)
    sent = []
  })

  it('an old sub-counter command still waiting in a queue is refused, nothing is recorded', async () => {
    const journal = store.replayModule('fest').length
    await dispatcher.handle(ws, { id: 'old-1', module: 'fest', action: 'RecordSubCounterEntries', payload: { subCounterId: 's', adults: 1, children: 0, families: 0 } }, [], STAFF)
    expect(sent).toEqual([{ id: 'old-1', ok: false, error: 'Unknown action: RecordSubCounterEntries' }])
    expect(store.replayModule('fest')).toHaveLength(journal)
  })

  it('the same command replayed (same id) is an idempotent success: one entry', async () => {
    const at = Date.now()
    await recordEntry('queued-1', 'e-1', at)
    await recordEntry('queued-1', 'e-1', at)
    expect(sent).toEqual([{ id: 'queued-1', ok: true }, { id: 'queued-1', ok: true, duplicate: true }])
    expect(entries()).toEqual([{ id: 'e-1', adults: 2, children: 1, recordedAt: at }])
  })

  it('another command with the same entryId is refused: Entry already exists', async () => {
    const at = Date.now()
    await recordEntry('cmd-a', 'e-1', at)
    await recordEntry('cmd-b', 'e-1', at)
    expect(sent[1]).toEqual({ id: 'cmd-b', ok: false, error: 'Entry already exists' })
    expect(entries()).toHaveLength(1)
  })

  it('a phone offline since the rehearsal: its entries clicked before the fest reset are refused, the journal is unchanged', async () => {
    const rehearsal = Date.now() - 3_600_000
    await recordEntry('rehearsal-1', 'r-1', rehearsal)
    const resetAt = new Date(Date.now() - 60_000)
    store.resetModule('fest', { id: 'reset-1', module: 'admin', type: 'ModuleResetInitiated', aggregateId: null, payload: { module: 'fest' }, occurredAt: resetAt.toISOString() })
    const journal = store.replayModule('fest').length

    await recordEntry('stale-1', 'r-2', resetAt.getTime() - 1)
    expect(sent.at(-1)).toEqual({ id: 'stale-1', ok: false, error: 'Entry recorded before the last reset' })
    expect(store.replayModule('fest')).toHaveLength(journal)
    expect(entries()).toEqual([])

    await recordEntry('fresh-1', 'f-1', resetAt.getTime())
    expect(entries().map(e => e.id)).toEqual(['f-1'])
  })

  it('a click time more than 12 hours behind the server is recorded at the server time', async () => {
    const before = Date.now()
    await recordEntry('old-clock-1', 'e-1', before - 13 * 3_600_000)
    expect(sent.at(-1)).toEqual({ id: 'old-clock-1', ok: true })
    const [entry] = entries() as unknown as { recordedAt: number }[]
    expect(entry.recordedAt).toBeGreaterThanOrEqual(before)
    expect(entry.recordedAt).toBeLessThanOrEqual(Date.now())
  })

  it('a rehearsal entry queued more than 12 hours before a fest reset is refused, not counted at the server time', async () => {
    const resetAt = new Date(Date.now() - 10 * 3_600_000)
    store.resetModule('fest', { id: 'reset-1', module: 'admin', type: 'ModuleResetInitiated', aggregateId: null, payload: { module: 'fest' }, occurredAt: resetAt.toISOString() })
    const journal = store.replayModule('fest').length

    await recordEntry('rehearsal-1', 'r-1', Date.now() - 20 * 3_600_000)
    expect(sent.at(-1)).toEqual({ id: 'rehearsal-1', ok: false, error: 'Entry recorded before the last reset' })
    expect(store.replayModule('fest')).toHaveLength(journal)
    expect(entries()).toEqual([])
  })
})
