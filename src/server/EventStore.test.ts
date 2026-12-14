import { describe, it, expect, beforeEach } from 'vitest'
import { EventStore } from './EventStore'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { existsSync, readFileSync, rmSync } from 'node:fs'

describe('EventStore', () => {
  let store: EventStore

  beforeEach(() => {
    store = new EventStore(':memory:')
  })

  it('appends and replays events for a module', async () => {
    await store.append({ id: '1', module: 'fest', type: 'ActivityCreated', aggregateId: 'a1', payload: { name: 'Quiz' }, occurredAt: new Date().toISOString() })
    await store.append({ id: '2', module: 'fest', type: 'ActivityCreated', aggregateId: 'a2', payload: { name: 'Atelier' }, occurredAt: new Date().toISOString() })

    const events = await store.replayModule('fest')
    expect(events).toHaveLength(2)
    expect(events[0].type).toBe('ActivityCreated')
    expect((events[0].payload as { name: string }).name).toBe('Quiz')
  })

  it('returns events ordered by occurredAt', async () => {
    await store.append({ id: '1', module: 'fest', type: 'ActivityCreated', aggregateId: 'a1', payload: {}, occurredAt: '2024-01-01T10:00:00.000Z' })
    await store.append({ id: '2', module: 'fest', type: 'ActivityDeleted', aggregateId: 'a1', payload: {}, occurredAt: '2024-01-01T10:00:01.000Z' })

    const events = await store.replayModule('fest')
    expect(events[0].type).toBe('ActivityCreated')
    expect(events[1].type).toBe('ActivityDeleted')
  })

  it('isolates events by module', async () => {
    await store.append({ id: '1', module: 'fest', type: 'ActivityCreated', aggregateId: 'a1', payload: {}, occurredAt: new Date().toISOString() })
    await store.append({ id: '2', module: 'crew', type: 'VolunteerCreated', aggregateId: 'v1', payload: {}, occurredAt: new Date().toISOString() })

    const festEvents = await store.replayModule('fest')
    expect(festEvents).toHaveLength(1)
    expect(festEvents[0].module).toBe('fest')
  })
})

describe('EventStore - order and erasure', () => {
  it('replays in append order, even when the clock stepped back between two events', () => {
    const store = new EventStore(':memory:')
    store.append({ id: '1', module: 'fest', type: 'RegistrationAdded', aggregateId: 'a1', payload: {}, occurredAt: '2024-01-01T10:00:05.000Z' })
    store.append({ id: '2', module: 'fest', type: 'RegistrationCancelled', aggregateId: 'a1', payload: {}, occurredAt: '2024-01-01T10:00:02.000Z' })
    expect(store.replayModuleSinceLastReset('fest').map(e => e.id)).toEqual(['1', '2'])
    expect(store.replayModule('fest').map(e => e.id)).toEqual(['1', '2'])
  })

  it('overwrites erased names on disk (secure_delete)', () => {
    const path = join(tmpdir(), `ludinator-erase-${crypto.randomUUID()}.db`)
    try {
      const store = new EventStore(path)
      const name = 'Zéphyrine-Introuvable'
      store.append({ id: '1', module: 'fest', type: 'Probe', aggregateId: null, payload: {}, occurredAt: '2024-01-01T10:00:00.000Z' },
        { setNames: [{ registrationId: 'r1', name }] })
      store.append({ id: '2', module: 'fest', type: 'PersonNamesErased', aggregateId: null, payload: {}, occurredAt: '2024-01-01T10:00:01.000Z' },
        { eraseNames: true })

      const bytes = [path, `${path}-wal`, `${path}-journal`].filter(existsSync).map(p => readFileSync(p).toString('utf8')).join('')
      expect(bytes.includes(name)).toBe(false)
    } finally {
      for (const p of [path, `${path}-wal`, `${path}-shm`, `${path}-journal`]) rmSync(p, { force: true })
    }
  })
})

describe('EventStore - replayModuleSinceLastReset', () => {
  let store: EventStore

  beforeEach(() => {
    store = new EventStore(':memory:')
  })

  it('returns all events when no reset exists', async () => {
    await store.append({ id: '1', module: 'crew', type: 'VolunteerCreated', aggregateId: null, payload: {}, occurredAt: '2024-01-01T00:00:00.000Z' })
    await store.append({ id: '2', module: 'crew', type: 'PostCreated', aggregateId: null, payload: {}, occurredAt: '2024-01-02T00:00:00.000Z' })

    const events = await (store as any).replayModuleSinceLastReset('crew')
    expect(events).toHaveLength(2)
  })

  it('returns only events after last reset', async () => {
    await store.append({ id: '1', module: 'crew', type: 'VolunteerCreated', aggregateId: null, payload: {}, occurredAt: '2024-01-01T00:00:00.000Z' })
    await store.append({ id: '2', module: 'admin', type: 'ModuleResetInitiated', aggregateId: null, payload: { module: 'crew' }, occurredAt: '2024-01-02T00:00:00.000Z' })
    await store.append({ id: '3', module: 'crew', type: 'PostCreated', aggregateId: null, payload: {}, occurredAt: '2024-01-03T00:00:00.000Z' })

    const events = await (store as any).replayModuleSinceLastReset('crew')
    expect(events).toHaveLength(1)
    expect(events[0].id).toBe('3')
  })

  it('returns empty array when reset is last event', async () => {
    await store.append({ id: '1', module: 'crew', type: 'VolunteerCreated', aggregateId: null, payload: {}, occurredAt: '2024-01-01T00:00:00.000Z' })
    await store.append({ id: '2', module: 'admin', type: 'ModuleResetInitiated', aggregateId: null, payload: { module: 'crew' }, occurredAt: '2024-01-02T00:00:00.000Z' })

    const events = await (store as any).replayModuleSinceLastReset('crew')
    expect(events).toHaveLength(0)
  })

  it('returns all events when reset is for different module', async () => {
    await store.append({ id: '1', module: 'crew', type: 'VolunteerCreated', aggregateId: null, payload: {}, occurredAt: '2024-01-01T00:00:00.000Z' })
    await store.append({ id: '2', module: 'admin', type: 'ModuleResetInitiated', aggregateId: null, payload: { module: 'fest' }, occurredAt: '2024-01-02T00:00:00.000Z' })
    await store.append({ id: '3', module: 'crew', type: 'PostCreated', aggregateId: null, payload: {}, occurredAt: '2024-01-03T00:00:00.000Z' })

    const events = await (store as any).replayModuleSinceLastReset('crew')
    expect(events).toHaveLength(2)
  })
})

describe('EventStore - person names registry', () => {
  let store: EventStore
  const event = (id: string) =>
    ({ id, module: 'fest', type: 'ActivityRegistered', aggregateId: 'a1', payload: {}, occurredAt: '2024-01-01T10:00:00.000Z' })

  beforeEach(() => {
    store = new EventStore(':memory:')
  })

  it('starts empty', () => {
    expect(store.personNames().size).toBe(0)
  })

  it('append with setNames writes the name', () => {
    store.append(event('e1'), { setNames: [{ registrationId: 'r-1', name: 'Léa' }] })
    expect(store.personNames().get('r-1')).toBe('Léa')
  })

  it('setNames on a known registration replaces the name', () => {
    store.append(event('e1'), { setNames: [{ registrationId: 'r-1', name: 'Léa' }] })
    store.append(event('e2'), { setNames: [{ registrationId: 'r-1', name: 'Léana' }] })
    expect(store.personNames().get('r-1')).toBe('Léana')
    expect(store.personNames().size).toBe(1)
  })

  it('a duplicate event id throws and applies none of its effects', () => {
    store.append(event('e1'), { setNames: [{ registrationId: 'r-1', name: 'Léa' }] })
    expect(() => store.append(event('e1'), { setNames: [{ registrationId: 'r-2', name: 'Tom' }] })).toThrow()
    expect(store.personNames().has('r-2')).toBe(false)
    expect(store.personNames().get('r-1')).toBe('Léa')
  })

  it('has tells whether an event id is stored, in any module', () => {
    expect(store.has('e1')).toBe(false)
    store.append(event('e1'))
    store.append({ ...event('e2'), module: 'admin' })
    expect(store.has('e1')).toBe(true)
    expect(store.has('e2')).toBe(true)
    expect(store.has('e3')).toBe(false)
  })

  it('deleteNames removes the names', () => {
    store.append(event('e1'), { setNames: [{ registrationId: 'r-1', name: 'Léa' }, { registrationId: 'r-2', name: 'Tom' }] })
    store.append(event('e2'), { deleteNames: ['r-1'] })
    expect(store.personNames().has('r-1')).toBe(false)
    expect(store.personNames().get('r-2')).toBe('Tom')
  })

  it('eraseNames empties the registry', () => {
    store.append(event('e1'), { setNames: [{ registrationId: 'r-1', name: 'Léa' }, { registrationId: 'r-2', name: 'Tom' }] })
    store.append(event('e2'), { eraseNames: true })
    expect(store.personNames().size).toBe(0)
  })

  it('effects are never stored in the event payload', () => {
    store.append(event('e1'), { setNames: [{ registrationId: 'r-1', name: 'Léa' }] })
    expect(JSON.stringify(store.replayModule('fest'))).not.toContain('Léa')
  })
})

describe('EventStore - resetModule', () => {
  let store: EventStore
  const reset = (id: string, module: string, n: number) =>
    ({ id, module: 'admin', type: 'ModuleResetInitiated', aggregateId: null, payload: { module }, occurredAt: `2024-01-01T10:00:0${n}.000Z` })

  beforeEach(() => {
    store = new EventStore(':memory:')
    store.append({ id: '1', module: 'crew', type: 'VolunteerCreated', aggregateId: 'v1', payload: {}, occurredAt: '2024-01-01T10:00:00.000Z' })
    store.append({ id: '2', module: 'fest', type: 'ActivityCreated', aggregateId: 'a1', payload: {}, occurredAt: '2024-01-01T10:00:00.000Z' },
      { setNames: [{ registrationId: 'r-1', name: 'Léa' }] })
  })

  it('keeps every event of the reset module and records the reset', () => {
    store.resetModule('crew', reset('x1', 'crew', 1))
    expect(store.replayModule('crew')).toHaveLength(1)
    expect(store.replayModule('admin').map(e => e.type)).toEqual(['ModuleResetInitiated'])
    expect(store.replayModuleSinceLastReset('crew')).toEqual([])
  })

  it('a crew reset leaves the names intact', () => {
    store.resetModule('crew', reset('x1', 'crew', 1))
    expect(store.personNames().get('r-1')).toBe('Léa')
  })

  it('a fest reset erases the names but keeps the fest events', () => {
    store.resetModule('fest', reset('x1', 'fest', 1))
    expect(store.personNames().size).toBe(0)
    expect(store.replayModule('fest')).toHaveLength(1)
    expect(store.replayModuleSinceLastReset('fest')).toEqual([])
  })

  it('a reset whose event id already exists throws and keeps the names', () => {
    store.resetModule('crew', reset('x1', 'crew', 1))
    expect(() => store.resetModule('fest', reset('x1', 'fest', 2))).toThrow()
    expect(store.personNames().get('r-1')).toBe('Léa')
    expect(store.replayModuleSinceLastReset('fest')).toHaveLength(1)
  })
})

describe('EventStore - replay order', () => {
  let store: EventStore

  beforeEach(() => {
    store = new EventStore(':memory:')
  })

  it('events with the same occurredAt replay in insertion order', () => {
    const at = '2024-01-01T10:00:00.000Z'
    for (const id of ['z', 'b', 'y', 'a', 'x']) {
      store.append({ id, module: 'fest', type: 'T', aggregateId: null, payload: {}, occurredAt: at })
    }
    expect(store.replayModuleSinceLastReset('fest').map(e => e.id)).toEqual(['z', 'b', 'y', 'a', 'x'])
  })

  it('an event appended after a reset with the same occurredAt is replayed; one appended before is not', () => {
    const at = '2024-01-01T10:00:00.000Z'
    store.append({ id: 'before', module: 'fest', type: 'T', aggregateId: null, payload: {}, occurredAt: at })
    store.resetModule('fest', { id: 'r', module: 'admin', type: 'ModuleResetInitiated', aggregateId: null, payload: { module: 'fest' }, occurredAt: at })
    store.append({ id: 'after', module: 'fest', type: 'T', aggregateId: null, payload: {}, occurredAt: at })
    expect(store.replayModuleSinceLastReset('fest').map(e => e.id)).toEqual(['after'])
  })
})

describe('EventStore - lastResetAt', () => {
  let store: EventStore
  const reset = (id: string, module: string, occurredAt: string) =>
    ({ id, module: 'admin', type: 'ModuleResetInitiated', aggregateId: null, payload: { module }, occurredAt })

  beforeEach(() => {
    store = new EventStore(':memory:')
  })

  it('is null when the module was never reset', () => {
    store.resetModule('crew', reset('r1', 'crew', '2024-01-01T10:00:00.000Z'))
    expect(store.lastResetAt('fest')).toBeNull()
  })

  it('is the time of the last reset of that module, the same one the replay starts after', () => {
    store.resetModule('fest', reset('r1', 'fest', '2024-01-01T10:00:00.000Z'))
    store.resetModule('crew', reset('r2', 'crew', '2024-01-03T10:00:00.000Z'))
    // Appended last, with an earlier clock: still the last reset (append order, as the replay).
    store.resetModule('fest', reset('r3', 'fest', '2024-01-02T09:00:00.000Z'))
    expect(store.lastResetAt('fest')).toBe('2024-01-02T09:00:00.000Z')
    expect(store.lastResetAt('crew')).toBe('2024-01-03T10:00:00.000Z')
  })
})
