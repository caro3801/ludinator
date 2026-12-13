import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CommandDispatcher } from './CommandDispatcher'
import { EventStore } from './EventStore'
import { ServerWebSocket } from 'bun'
import { FestCommandHandler } from './fest/FestCommandHandler'
import type { Actor } from './auth/domain/Actor'

const ADMIN: Actor = { id: 'admin-1', role: 'admin' }

describe('CommandDispatcher', () => {
  let store: EventStore
  let dispatcher: CommandDispatcher

  beforeEach(() => {
    store = new EventStore(':memory:')
    dispatcher = new CommandDispatcher(store)
  })

  it('handles a fest command and returns broadcast state', async () => {
    const sendMock = vi.fn()
    const fakeWs = { send: sendMock } as unknown as ServerWebSocket<unknown>
    const clients = new Set([fakeWs])

    await dispatcher.handle(
      fakeWs,
      { id: 'cmd-1', module: 'fest', action: 'CreateActivity', payload: { name: 'Quiz', location: null } },
      clients,
      ADMIN
    )

    expect(sendMock).toHaveBeenCalledTimes(2)
    const ack = JSON.parse(sendMock.mock.calls[0][0] as string)
    expect(ack).toEqual({ id: 'cmd-1', ok: true })

    const broadcast = JSON.parse(sendMock.mock.calls[1][0] as string)
    expect(broadcast.type).toBe('state')
    expect(broadcast.module).toBe('fest')
    expect(broadcast.data.activities).toHaveLength(1)
  })

  it('sends error ack on validation failure', async () => {
    const sendMock = vi.fn()
    const fakeWs = { send: sendMock } as unknown as ServerWebSocket<unknown>
    const clients = new Set([fakeWs])

    await dispatcher.handle(
      fakeWs,
      { id: 'cmd-2', module: 'fest', action: 'CreateActivity', payload: { name: '', location: null } },
      clients,
      ADMIN
    )

    const ack = JSON.parse(sendMock.mock.calls[0][0] as string)
    expect(ack.ok).toBe(false)
    expect(ack.error).toBeDefined()
  })

  it('returns snapshots for all registered modules', () => {
    const snapshots = dispatcher.snapshots()
    const festSnapshot = snapshots.find(s => s.module === 'fest')
    expect(festSnapshot).toBeDefined()
    expect((festSnapshot as { data: { activities: unknown[] } }).data.activities).toEqual([])
  })

  it('rejects the removed mioum module as unknown', async () => {
    const sendMock = vi.fn()
    const fakeWs = { send: sendMock } as unknown as ServerWebSocket<unknown>
    await dispatcher.handle(
      fakeWs,
      { id: 'cmd-x', module: 'mioum', action: 'CreateProduct', payload: {} },
      new Set([fakeWs]),
      ADMIN
    )
    expect(JSON.parse(sendMock.mock.calls[0][0] as string)).toEqual({ id: 'cmd-x', ok: false, error: 'Unknown module: mioum' })
  })

  it('exposes snapshots for crew and fest only', () => {
    expect(dispatcher.snapshots().map(s => s.module).sort()).toEqual(['crew', 'fest'])
  })

  it('passes the actor given to handle to the module handler', async () => {
    const spy = vi.spyOn(FestCommandHandler.prototype, 'execute')
    const fakeWs = { send: vi.fn() } as unknown as ServerWebSocket<unknown>
    const actor: Actor = { id: 'u-1', role: 'staff' }
    await dispatcher.handle(
      fakeWs,
      { id: 'cmd-a', module: 'fest', action: 'CreateActivity', payload: { name: 'Quiz', location: null } },
      new Set([fakeWs]),
      actor
    )
    expect(spy).toHaveBeenCalledWith('CreateActivity', { name: 'Quiz', location: null }, actor)
    spy.mockRestore()
  })
  describe('event effects', () => {
    const withEffects = (name: string, registrationId: string) => ({
      type: 'Probe', module: 'fest', aggregateId: null, payload: { registrationId }, occurredAt: '2024-01-01T10:00:00.000Z',
      effects: { setNames: [{ registrationId, name }] },
    })

    it('applies the effects returned by the handler and never stores them in the payload', async () => {
      const spy = vi.spyOn(FestCommandHandler.prototype, 'execute')
        .mockImplementation(() => withEffects('Léa', 'r-1') as unknown as ReturnType<FestCommandHandler['execute']>)
      const fakeWs = { send: vi.fn() } as unknown as ServerWebSocket<unknown>
      await dispatcher.handle(fakeWs, { id: 'cmd-e', module: 'fest', action: 'Probe', payload: {} }, new Set([fakeWs]), ADMIN)
      spy.mockRestore()

      expect(store.personNames().get('r-1')).toBe('Léa')
      const [stored] = store.replayModule('fest')
      expect(stored.id).toBe('cmd-e')
      expect(stored.payload).toEqual({ registrationId: 'r-1' })
      expect(JSON.stringify(stored)).not.toContain('effects')
      expect(JSON.stringify(stored)).not.toContain('Léa')
    })

    it('a replayed command id is refused and leaves no orphan name', async () => {
      const spy = vi.spyOn(FestCommandHandler.prototype, 'execute')
        .mockImplementationOnce(() => withEffects('Léa', 'r-1') as unknown as ReturnType<FestCommandHandler['execute']>)
        .mockImplementationOnce(() => withEffects('Tom', 'r-2') as unknown as ReturnType<FestCommandHandler['execute']>)
      const send = vi.fn()
      const fakeWs = { send } as unknown as ServerWebSocket<unknown>
      await dispatcher.handle(fakeWs, { id: 'cmd-d', module: 'fest', action: 'Probe', payload: {} }, new Set([fakeWs]), ADMIN)
      send.mockClear()
      await dispatcher.handle(fakeWs, { id: 'cmd-d', module: 'fest', action: 'Probe', payload: {} }, new Set([fakeWs]), ADMIN)
      spy.mockRestore()

      expect(JSON.parse(send.mock.calls[0][0] as string)).toMatchObject({ id: 'cmd-d', ok: false })
      expect(store.personNames().has('r-2')).toBe(false)
      expect(store.replayModule('fest')).toHaveLength(1)
    })
  })
})
