import { describe, it, expect } from 'vitest'
import { findOverlap, conflictsOf, SlotWindows } from './overlap'
import { TimeWindow } from './TimeWindow'

const windows = (entries: Record<string, [string, string, string]>): SlotWindows =>
  new Map(Object.entries(entries).map(([id, [d, s, e]]) => [id, new TimeWindow(d, s, e)]))

describe('findOverlap', () => {
  const assignments = [{ volunteerId: 'alice', slotId: 'a' }]

  it('returns the other slot when windows overlap on the same day', () => {
    const w = windows({ a: ['samedi', '18:00', '20:00'] })
    expect(findOverlap('alice', new TimeWindow('samedi', '19:00', '21:00'), assignments, w)).toBe('a')
  })

  it('returns null when windows are edge to edge', () => {
    const w = windows({ a: ['samedi', '18:00', '20:00'] })
    expect(findOverlap('alice', new TimeWindow('samedi', '20:00', '22:00'), assignments, w)).toBeNull()
  })

  it('returns null on another day with the same hours', () => {
    const w = windows({ a: ['samedi', '18:00', '20:00'] })
    expect(findOverlap('alice', new TimeWindow('dimanche', '18:00', '20:00'), assignments, w)).toBeNull()
  })

  it('ignores the given slot', () => {
    const w = windows({ a: ['samedi', '18:00', '20:00'] })
    expect(findOverlap('alice', new TimeWindow('samedi', '19:00', '21:00'), assignments, w, 'a')).toBeNull()
  })

  it('ignores other volunteers and slots missing from windows', () => {
    const w = windows({ a: ['samedi', '18:00', '20:00'] })
    expect(findOverlap('bob', new TimeWindow('samedi', '19:00', '21:00'), assignments, w)).toBeNull()
    expect(findOverlap('alice', new TimeWindow('samedi', '19:00', '21:00'), assignments, new Map())).toBeNull()
  })
})

describe('conflictsOf', () => {
  const post = (slots: { id: string, day: string, startTime: string, endTime: string }[]) => ({
    id: 'p', name: 'Bar', minVolunteers: 1,
    slots: slots.map(s => ({ id: s.id, postId: 'p', window: { day: s.day, startTime: s.startTime, endTime: s.endTime } })),
  })

  it('uses the current slot windows, not the stored copy', () => {
    const state = {
      posts: [post([{ id: 's1', day: 'samedi', startTime: '18:00', endTime: '20:00' }, { id: 's2', day: 'samedi', startTime: '19:00', endTime: '21:00' }])],
      schedule: {
        id: 'sch', editionId: 'e',
        assignments: [
          { id: '1', volunteerId: 'alice', slotId: 's1', window: { day: 'samedi', startTime: '08:00', endTime: '09:00' } },
          { id: '2', volunteerId: 'alice', slotId: 's2', window: { day: 'samedi', startTime: '10:00', endTime: '11:00' } },
        ],
      },
    }
    expect(conflictsOf(state)).toEqual([{ volunteerId: 'alice', slotIdA: 's1', slotIdB: 's2' }])
  })

  it('returns nothing without a schedule or without overlap', () => {
    expect(conflictsOf({ posts: [], schedule: null })).toEqual([])
  })
})
