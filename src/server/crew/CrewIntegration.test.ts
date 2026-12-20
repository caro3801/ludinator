import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { EventStore } from '../EventStore'
import { CommandDispatcher } from '../CommandDispatcher'
import { ServerWebSocket, Server } from 'bun'
import type { Actor } from '../auth/domain/Actor'

describe('Crew integration', () => {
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

  it('sends initial crew snapshot on connection', async () => {
    const ws3 = new WebSocket(`ws://localhost:${server.port}`)
    const snapshot = await new Promise<{ volunteers: unknown[], posts: unknown[], schedule: unknown }>(resolve => {
      ws3.onmessage = ({ data }) => {
        const msg = JSON.parse(data as string)
        if (msg.type === 'state' && msg.module === 'crew') resolve(msg.data)
      }
    })
    expect(snapshot.volunteers).toEqual([])
    expect(snapshot.posts).toEqual([])
    expect(snapshot.schedule).toBeNull()
    ws3.close()
  })

  it('creates a volunteer and broadcasts to all clients', async () => {
    const promise1 = new Promise<{ volunteers: { name: string }[] }>(resolve => {
      ws1.addEventListener('message', ({ data }) => {
        const msg = JSON.parse(data as string)
        if (msg.type === 'state' && msg.module === 'crew' && msg.data.volunteers.length > 0) resolve(msg.data)
      })
    })
    const promise2 = new Promise<{ volunteers: { name: string }[] }>(resolve => {
      ws2.addEventListener('message', ({ data }) => {
        const msg = JSON.parse(data as string)
        if (msg.type === 'state' && msg.module === 'crew' && msg.data.volunteers.length > 0) resolve(msg.data)
      })
    })

    ws1.send(JSON.stringify({ id: 'cmd-1', module: 'crew', action: 'CreateVolunteer', payload: { name: 'Alice' } }))

    const [state1, state2] = await Promise.all([promise1, promise2])
    expect(state1.volunteers[0].name).toBe('Alice')
    expect(state2.volunteers[0].name).toBe('Alice')
  })

  it('full flow: create post, add slot, assign volunteer', async () => {
    const postStatePromise = new Promise<{ posts: { id: string }[] }>(resolve => {
      ws1.addEventListener('message', ({ data }) => {
        const msg = JSON.parse(data as string)
        if (msg.type === 'state' && msg.module === 'crew' && msg.data.posts.length > 0) resolve(msg.data)
      })
    })
    ws1.send(JSON.stringify({ id: 'cmd-2', module: 'crew', action: 'CreatePost', payload: { name: 'Bar', minVolunteers: 1 } }))
    await postStatePromise

    const state1 = dispatcher.snapshots().find(s => s.module === 'crew')!.data as { posts: { id: string }[] }
    const postId = state1.posts[0].id

    const slotStatePromise = new Promise<{ posts: { slots: { id: string }[] }[] }>(resolve => {
      ws1.addEventListener('message', ({ data }) => {
        const msg = JSON.parse(data as string)
        if (msg.type === 'state' && msg.module === 'crew' && msg.data.posts[0]?.slots?.length > 0) resolve(msg.data)
      })
    })
    ws1.send(JSON.stringify({ id: 'cmd-3', module: 'crew', action: 'AddSlotToPost', payload: { postId, day: 'samedi', startTime: '10:00', endTime: '14:00' } }))
    await slotStatePromise

    const state2 = dispatcher.snapshots().find(s => s.module === 'crew')!.data as { posts: { slots: { id: string }[] }[], volunteers: { id: string }[] }
    const slotId = state2.posts[0].slots[0].id
    const volunteerId = state2.volunteers[0].id

    const assignStatePromise = new Promise<{ schedule: { assignments: { volunteerId: string, slotId: string }[] } }>(resolve => {
      ws1.addEventListener('message', ({ data }) => {
        const msg = JSON.parse(data as string)
        if (msg.type === 'state' && msg.module === 'crew' && msg.data.schedule?.assignments?.length > 0) resolve(msg.data)
      })
    })
    ws1.send(JSON.stringify({ id: 'cmd-4', module: 'crew', action: 'AssignVolunteer', payload: { volunteerId, slotId } }))
    const finalState = await assignStatePromise

    expect(finalState.schedule.assignments).toHaveLength(1)
    expect(finalState.schedule.assignments[0].volunteerId).toBe(volunteerId)
  })

  it('an overlapping AssignVolunteer is refused with ok:false and nothing is appended', async () => {
    const state = dispatcher.snapshots().find(s => s.module === 'crew')!.data as { posts: { id: string }[], volunteers: { id: string }[] }
    const postId = state.posts[0].id
    const volunteerId = state.volunteers[0].id

    // Alice is already on samedi 10:00-14:00: add a slot overlapping it
    const slotAck = new Promise<{ ok: boolean }>(resolve => {
      ws1.addEventListener('message', ({ data }) => {
        const msg = JSON.parse(data as string)
        if (msg.id === 'cmd-overlap-slot') resolve(msg)
      })
    })
    ws1.send(JSON.stringify({ id: 'cmd-overlap-slot', module: 'crew', action: 'AddSlotToPost', payload: { postId, day: 'samedi', startTime: '13:00', endTime: '15:00' } }))
    expect((await slotAck).ok).toBe(true)
    const slots = (dispatcher.snapshots().find(s => s.module === 'crew')!.data as { posts: { slots: { id: string }[] }[] }).posts[0].slots
    const overlapping = slots[1].id

    const before = store.replayModule('crew').length
    const ackPromise = new Promise<{ ok: boolean, error?: string }>(resolve => {
      ws1.addEventListener('message', ({ data }) => {
        const msg = JSON.parse(data as string)
        if (msg.id === 'cmd-overlap') resolve(msg)
      })
    })
    ws1.send(JSON.stringify({ id: 'cmd-overlap', module: 'crew', action: 'AssignVolunteer', payload: { volunteerId, slotId: overlapping } }))
    const ack = await ackPromise

    expect(ack.ok).toBe(false)
    expect(ack.error).toContain(volunteerId)
    expect(store.replayModule('crew')).toHaveLength(before)
  })

  it('validation error returns ok:false ack', async () => {
    const ackPromise = new Promise<{ ok: boolean, error?: string }>(resolve => {
      ws1.addEventListener('message', ({ data }) => {
        const msg = JSON.parse(data as string)
        if (msg.id === 'cmd-err') resolve(msg)
      })
    })
    ws1.send(JSON.stringify({ id: 'cmd-err', module: 'crew', action: 'CreateVolunteer', payload: { name: '' } }))
    const ack = await ackPromise

    expect(ack.ok).toBe(false)
    expect(ack.error).toBeDefined()
  })
  it('name refusals reach the client as their French text', async () => {
    const ack = (id: string) => new Promise<{ ok: boolean, error?: string }>(resolve => {
      const listener = ({ data }: MessageEvent) => {
        const msg = JSON.parse(data as string)
        if (msg.id === id) { ws1.removeEventListener('message', listener); resolve(msg) }
      }
      ws1.addEventListener('message', listener)
    })
    const tooLong = ack('cmd-long')
    ws1.send(JSON.stringify({ id: 'cmd-long', module: 'crew', action: 'CreateVolunteer', payload: { name: 'a'.repeat(101) } }))
    expect(await tooLong).toEqual({ id: 'cmd-long', ok: false, error: 'Nom trop long (100 caractères maximum).' })

    const created = ack('cmd-zoe')
    ws1.send(JSON.stringify({ id: 'cmd-zoe', module: 'crew', action: 'CreateVolunteer', payload: { name: 'Zoé Lenoir' } }))
    expect((await created).ok).toBe(true)
    const homonym = ack('cmd-zoe-2')
    ws1.send(JSON.stringify({ id: 'cmd-zoe-2', module: 'crew', action: 'CreateVolunteer', payload: { name: 'zoe  LENOIR' } }))
    expect(await homonym).toEqual({ id: 'cmd-zoe-2', ok: false, error: 'Un bénévole avec le nom "zoe LENOIR" existe déjà.' })
  })

  it('LinkAccount then UnlinkAccount go through the handler and are broadcast', async () => {
    const waitForLinks = (predicate: (links: { accountId: string; volunteerId: string }[]) => boolean) =>
      new Promise<{ accountLinks: { accountId: string; volunteerId: string }[]; volunteers: { id: string; name: string }[] }>(resolve => {
        const listener = ({ data }: MessageEvent) => {
          const msg = JSON.parse(data as string)
          if (msg.type === 'state' && msg.module === 'crew' && predicate(msg.data.accountLinks)) {
            ws2.removeEventListener('message', listener)
            resolve(msg.data)
          }
        }
        ws2.addEventListener('message', listener)
      })

    const linkedPromise = waitForLinks(links => links.length > 0)
    ws1.send(JSON.stringify({ id: 'cmd-link', module: 'crew', action: 'LinkAccount', payload: { accountId: 'kc-1', accountName: 'Léa Martin' } }))
    const linked = await linkedPromise
    const lea = linked.volunteers.find(v => v.name === 'Léa Martin')!
    expect(linked.accountLinks).toEqual([{ accountId: 'kc-1', volunteerId: lea.id }])

    const unlinkedPromise = waitForLinks(links => links.length === 0)
    ws1.send(JSON.stringify({ id: 'cmd-unlink', module: 'crew', action: 'UnlinkAccount', payload: { accountId: 'kc-1' } }))
    const unlinked = await unlinkedPromise
    expect(unlinked.accountLinks).toEqual([])
  })
})

describe('Crew integration: staff taking the last place', () => {
  it('the first TakeSlot succeeds, the second is refused with slot-full and the log holds one assignment', async () => {
    const store = new EventStore(':memory:')
    store.append({ id: 'days', module: 'crew', type: 'EditionDaysSet', aggregateId: null, payload: { dates: ['2026-07-04'] }, occurredAt: '2024-01-01T00:00:00.000Z' })
    const dispatcher = new CommandDispatcher(store)
    const admin: Actor = { id: 'admin-1', role: 'admin' }
    const acks: { id: string, ok: boolean, error?: string }[] = []
    const sink = { send: (m: string) => { const msg = JSON.parse(m); if ('ok' in msg) acks.push(msg) } }
    const send = (id: string, action: string, payload: unknown, actor: Actor) =>
      dispatcher.handle(sink, { id, module: 'crew', action, payload }, [], actor)
    const state = () => dispatcher.snapshots().find(s => s.module === 'crew')!.data as {
      volunteers: { id: string }[], posts: { id: string, slots: { id: string }[] }[], schedule: { assignments: unknown[] } | null }

    await send('v1', 'CreateVolunteer', { name: 'Tom' }, admin)
    await send('v2', 'CreateVolunteer', { name: 'Léa' }, admin)
    const [tom, lea] = state().volunteers
    await send('l1', 'LinkAccount', { accountId: 'u-tom', accountName: 'Tom', volunteerId: tom.id }, admin)
    await send('l2', 'LinkAccount', { accountId: 'u-lea', accountName: 'Léa', volunteerId: lea.id }, admin)
    await send('p1', 'CreatePost', { name: 'Bar', minVolunteers: 1 }, admin)
    const postId = state().posts[0].id
    await send('s1', 'AddSlotToPost', { postId, day: 'samedi', startTime: '19:00', endTime: '21:00' }, admin)
    const slotId = state().posts[0].slots[0].id
    acks.length = 0

    await send('t1', 'TakeSlot', { slotId }, { id: 'u-tom', role: 'staff' })
    await send('t2', 'TakeSlot', { slotId }, { id: 'u-lea', role: 'staff' })

    expect(acks).toEqual([{ id: 't1', ok: true }, { id: 't2', ok: false, error: 'slot-full' }])
    expect(state().schedule!.assignments).toHaveLength(1)
    expect(store.replayModule('crew').filter(e => e.type === 'VolunteerAssigned')).toHaveLength(1)
  })
})
