import { describe, it, expect } from 'vitest'
import { CorrectEntry } from './CorrectEntry'
import { EntryCorrected } from '../../domain/events'

const T = Date.UTC(2026, 6, 4, 14, 32)
const entries = [{ id: 'e-1', adults: 2, children: 1, recordedAt: T }]

describe('CorrectEntry', () => {
  it('emits EntryCorrected with the new counts', () => {
    const event = new CorrectEntry().execute({ entries, entryId: 'e-1', adults: 3, children: 0 })
    expect(event).toBeInstanceOf(EntryCorrected)
    expect(event.aggregateId).toBe('entries')
    expect(event.payload).toEqual({ entryId: 'e-1', adults: 3, children: 0 })
  })

  it('refuses an unknown entry', () => {
    expect(() => new CorrectEntry().execute({ entries, entryId: 'e-2', adults: 1, children: 0 })).toThrow('Entry not found')
  })

  it('refuses invalid counts', () => {
    expect(() => new CorrectEntry().execute({ entries, entryId: 'e-1', adults: 0, children: 0 })).toThrow('An entry counts at least one person')
    expect(() => new CorrectEntry().execute({ entries, entryId: 'e-1', adults: 1, children: 100 })).toThrow('Counts must be integers from 0 to 99')
  })
})
