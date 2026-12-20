import { describe, it, expect } from 'vitest'
import { DeleteEntry } from './DeleteEntry'
import { EntryDeleted } from '../../domain/events'

const entries = [{ id: 'e-1', adults: 2, children: 1, recordedAt: Date.UTC(2026, 6, 4, 14, 32) }]

describe('DeleteEntry', () => {
  it('emits EntryDeleted', () => {
    const event = new DeleteEntry().execute({ entries, entryId: 'e-1' })
    expect(event).toBeInstanceOf(EntryDeleted)
    expect(event.aggregateId).toBe('entries')
    expect(event.payload).toEqual({ entryId: 'e-1' })
  })

  it('refuses an unknown entry', () => {
    expect(() => new DeleteEntry().execute({ entries, entryId: 'e-2' })).toThrow('Entry not found')
  })
})
