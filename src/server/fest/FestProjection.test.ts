import { describe, it, expect } from 'vitest'
import { FestProjection } from './FestProjection'
import { EventStore } from '../EventStore'
import { Activity } from '../../fest/domain/model/Activity'
import { TimeWindow } from '../../fest/domain/model/TimeWindow'

describe('FestProjection', () => {
  it('starts with empty state', () => {
    const store = new EventStore(':memory:')
    const state = new FestProjection(store).rebuild()
    expect(state.activities).toEqual([])
    expect(state.entries).toEqual([])
    expect(state).not.toHaveProperty('entryLog')
  })

  it('adds activity from ActivityCreated', () => {
    const store = new EventStore(':memory:')
    const activity = Activity.create('Escape Game').toJSON()
    store.append({ id: '1', module: 'fest', type: 'ActivityCreated', aggregateId: activity.id, payload: activity, occurredAt: new Date().toISOString() })
    const state = new FestProjection(store).rebuild()
    expect(state.activities).toHaveLength(1)
    expect(state.activities[0].name).toBe('Escape Game')
  })

  it('removes activity from ActivityDeleted', () => {
    const store = new EventStore(':memory:')
    const activity = Activity.create('Quiz').toJSON()
    store.append({ id: '1', module: 'fest', type: 'ActivityCreated', aggregateId: activity.id, payload: activity, occurredAt: '2024-01-01T10:00:00.000Z' })
    store.append({ id: '2', module: 'fest', type: 'ActivityDeleted', aggregateId: activity.id, payload: { activityId: activity.id }, occurredAt: '2024-01-01T10:00:01.000Z' })
    const state = new FestProjection(store).rebuild()
    expect(state.activities).toHaveLength(0)
  })

  it('updates activity name from ActivityNameUpdated', () => {
    const store = new EventStore(':memory:')
    const a = Activity.create('Escape Game')
    store.append({ id: '1', module: 'fest', type: 'ActivityCreated', aggregateId: a.id, payload: a.toJSON(), occurredAt: '2024-01-01T10:00:00.000Z' })
    a.updateName('Super Escape')
    store.append({ id: '2', module: 'fest', type: 'ActivityNameUpdated', aggregateId: a.id, payload: a.toJSON(), occurredAt: '2024-01-01T10:00:01.000Z' })
    const state = new FestProjection(store).rebuild()
    expect(state.activities[0].name).toBe('Super Escape')
  })

  it('replays a journal holding old sub-counter events: they are ignored, only the new entry shows', () => {
    const store = new EventStore(':memory:')
    const log = { id: 'log-1', editionId: 'edition-2024', subCounters: [{ id: 'sc-1', label: 'Samedi', batches: [] as unknown[] }] }
    const withBatch = { ...log, subCounters: [{ ...log.subCounters[0], batches: [{ id: 'b-1', adults: 5, children: 2, families: 1, timestamp: 1 }] }] }
    const at = '2026-07-04T14:00:00.000Z'
    store.append({ id: '1', module: 'fest', type: 'SubCounterAdded', aggregateId: 'log-1', payload: log, occurredAt: at })
    store.append({ id: '2', module: 'fest', type: 'EntriesRecorded', aggregateId: 'log-1', payload: withBatch, occurredAt: at })
    store.append({ id: '3', module: 'fest', type: 'SubCounterBatchUpdated', aggregateId: 'log-1', payload: withBatch, occurredAt: at })
    store.append({ id: '4', module: 'fest', type: 'SubCounterBatchDeleted', aggregateId: 'log-1', payload: log, occurredAt: at })
    store.append({ id: '5', module: 'fest', type: 'SubCounterRemoved', aggregateId: 'log-1', payload: { ...log, subCounters: [] }, occurredAt: at })
    store.append({ id: '6', module: 'fest', type: 'EntryRecorded', aggregateId: 'entries', payload: { entryId: 'e-1', adults: 2, children: 1, recordedAt: 42 }, occurredAt: at })
    const state = new FestProjection(store).rebuild()
    expect(state.entries).toEqual([{ id: 'e-1', adults: 2, children: 1, recordedAt: 42 }])
    expect(state).not.toHaveProperty('entryLog')
  })

  describe('entries', () => {
    const T = Date.UTC(2026, 6, 4, 14, 32)
    let seq = 0
    const append = (store: EventStore, type: string, payload: unknown): void => {
      seq++
      store.append({ id: `entry-${seq}`, module: 'fest', type, aggregateId: 'entries', payload, occurredAt: '2026-07-04T14:40:00.000Z' })
    }
    const recorded = (store: EventStore, entryId: string, adults: number, children: number, recordedAt: number): void =>
      append(store, 'EntryRecorded', { entryId, adults, children, recordedAt })

    it('starts with no entry', () => {
      expect(new FestProjection(new EventStore(':memory:')).rebuild().entries).toEqual([])
    })

    it('lists the recorded entries by click time; the same time keeps the arrival order', () => {
      const store = new EventStore(':memory:')
      recorded(store, 'late', 1, 0, T + 60_000)
      recorded(store, 'first', 2, 1, T)
      recorded(store, 'second', 0, 3, T)
      recorded(store, 'early', 1, 1, T - 60_000)
      expect(new FestProjection(store).rebuild().entries).toEqual([
        { id: 'early', adults: 1, children: 1, recordedAt: T - 60_000 },
        { id: 'first', adults: 2, children: 1, recordedAt: T },
        { id: 'second', adults: 0, children: 3, recordedAt: T },
        { id: 'late', adults: 1, children: 0, recordedAt: T + 60_000 },
      ])
    })

    it('ties anywhere (first, middle, last place) keep the arrival order', () => {
      const store = new EventStore(':memory:')
      recorded(store, 'm1', 1, 0, T)
      recorded(store, 'l1', 1, 0, T + 2)
      recorded(store, 'f1', 1, 0, T - 2)
      recorded(store, 'm2', 1, 0, T)
      recorded(store, 'f2', 1, 0, T - 2)
      recorded(store, 'l2', 1, 0, T + 2)
      recorded(store, 'b', 1, 0, T + 1)
      recorded(store, 'm3', 1, 0, T)
      recorded(store, 'a', 1, 0, T - 1)
      recorded(store, 'f3', 1, 0, T - 2)
      recorded(store, 'l3', 1, 0, T + 2)
      expect(new FestProjection(store).rebuild().entries.map((e) => e.id))
        .toEqual(['f1', 'f2', 'f3', 'a', 'm1', 'm2', 'm3', 'b', 'l1', 'l2', 'l3'])
    })

    it('matches a stable sort by click time over many shuffled arrivals', () => {
      const store = new EventStore(':memory:')
      let seed = 7
      const next = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648)
      const arrivals = Array.from({ length: 300 }, (_, i) => ({ id: `r${i}`, recordedAt: T + (next() % 40) * 1000 }))
      for (const { id, recordedAt } of arrivals) recorded(store, id, 1, 0, recordedAt)
      const expected = arrivals.map((e, order) => ({ ...e, order }))
        .sort((x, y) => x.recordedAt - y.recordedAt || x.order - y.order).map((e) => e.id)
      expect(new FestProjection(store).rebuild().entries.map((e) => e.id)).toEqual(expected)
    })

    it('a correction replaces the counts and keeps the place; a deletion removes the entry', () => {
      const store = new EventStore(':memory:')
      recorded(store, 'a', 2, 1, T)
      recorded(store, 'b', 1, 0, T + 1)
      append(store, 'EntryCorrected', { entryId: 'a', adults: 4, children: 0 })
      append(store, 'EntryDeleted', { entryId: 'b' })
      expect(new FestProjection(store).rebuild().entries).toEqual([{ id: 'a', adults: 4, children: 0, recordedAt: T }])
    })

    it('entries recorded before the last fest reset are not replayed', () => {
      const store = new EventStore(':memory:')
      recorded(store, 'rehearsal', 3, 0, T)
      store.resetModule('fest', { id: 'reset', module: 'admin', type: 'ModuleResetInitiated', aggregateId: null, payload: { module: 'fest' }, occurredAt: '2026-07-04T15:00:00.000Z' })
      recorded(store, 'festival', 1, 0, T + 3_600_000)
      expect(new FestProjection(store).rebuild().entries.map(e => e.id)).toEqual(['festival'])
    })
  })

  it('adds slot from SlotAddedToActivity', () => {
    const store = new EventStore(':memory:')
    const a = Activity.create('Quiz')
    store.append({ id: '1', module: 'fest', type: 'ActivityCreated', aggregateId: a.id, payload: a.toJSON(), occurredAt: '2024-01-01T10:00:00.000Z' })
    a.addSlot(new TimeWindow('saturday', '10:00', '12:00'))
    store.append({ id: '2', module: 'fest', type: 'SlotAddedToActivity', aggregateId: a.id, payload: a.toJSON(), occurredAt: '2024-01-01T10:00:01.000Z' })
    const state = new FestProjection(store).rebuild()
    expect(state.activities[0].slots).toHaveLength(1)
  })

  describe('registrations', () => {
    const at = (n: number): string => `2024-01-01T10:00:${String(n).padStart(2, '0')}.000Z`

    it('joins the names registry and ranks the waitlist; slots carry their counts', () => {
      const store = new EventStore(':memory:')
      const a = Activity.create('Tournoi')
      store.append({ id: '1', module: 'fest', type: 'ActivityCreated', aggregateId: a.id, payload: a.toJSON(), occurredAt: at(0) })
      const slot = a.addSlot(new TimeWindow('samedi', '15:00', '17:00'), { max: 1 })
      slot.addRegistration('lea', 'Léa')
      slot.addRegistration('tom', 'Tom')
      slot.addRegistration('ines', 'Inès')
      store.append({ id: '2', module: 'fest', type: 'RegistrationAdded', aggregateId: a.id, payload: a.toJSON(), occurredAt: at(1) },
        { setNames: [{ registrationId: 'lea', name: 'Léa' }, { registrationId: 'tom', name: 'Tom' }] })

      const projected = new FestProjection(store).rebuild().activities[0].slots[0]
      expect(projected.registeredCount).toBe(1)
      expect(projected.waitlistCount).toBe(2)
      expect(projected.registrations).toEqual([
        { id: 'lea', waitlisted: false, rank: null, promotedAt: null, personName: 'Léa' },
        { id: 'tom', waitlisted: true, rank: 1, promotedAt: null, personName: 'Tom' },
        { id: 'ines', waitlisted: true, rank: 2, promotedAt: null, personName: null },
      ])
    })

    it('an old event carrying personName never feeds the projected name', () => {
      const store = new EventStore(':memory:')
      const slot = { id: 's-old', activityId: 'a-old', window: { day: 'saturday', startTime: '10:00', endTime: '12:00' }, minParticipants: null, maxParticipants: null, registrations: [] as unknown[] }
      store.append({ id: '1', module: 'fest', type: 'ActivityCreated', aggregateId: 'a-old', payload: { id: 'a-old', name: 'Quiz', location: null, slots: [] }, occurredAt: at(0) })
      slot.registrations = [{ id: 'r-old', slotId: 's-old', personName: 'Léa', waitlisted: false }]
      store.append({ id: '2', module: 'fest', type: 'RegistrationAdded', aggregateId: 'a-old', payload: { id: 'a-old', name: 'Quiz', location: null, slots: [slot] }, occurredAt: at(1) })

      const projected = new FestProjection(store).rebuild().activities[0].slots[0]
      expect(projected.registrations).toEqual([{ id: 'r-old', waitlisted: false, rank: null, promotedAt: null, personName: null }])
      expect(JSON.stringify(new FestProjection(store).rebuild())).not.toContain('Léa')
      expect(projected.registeredCount).toBe(1)
      expect(projected.waitlistCount).toBe(0)
    })
  })
})
