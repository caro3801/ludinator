import { describe, it, expect } from 'vitest'
import { Entry, isValidEntryGroup, MAX_ENTRY_COUNT } from './Entry'
import { ValidationError } from '../errors/ValidationError'

const T = Date.UTC(2026, 6, 4, 14, 32)

describe('Entry', () => {
  it('creates a group with its counts and click time', () => {
    const entry = Entry.create({ id: 'e-1', adults: 2, children: 1, recordedAt: T })
    expect(entry).toEqual({ id: 'e-1', adults: 2, children: 1, recordedAt: T })
  })

  it('accepts children only, or adults only, up to 99 each', () => {
    expect(Entry.create({ id: 'e', adults: 0, children: 1, recordedAt: T }).children).toBe(1)
    expect(Entry.create({ id: 'e', adults: 99, children: 99, recordedAt: T }).adults).toBe(99)
  })

  it('counts at least one person', () => {
    expect(() => Entry.create({ id: 'e', adults: 0, children: 0, recordedAt: T }))
      .toThrow(new ValidationError('An entry counts at least one person'))
  })

  it('counts are integers from 0 to 99', () => {
    for (const [adults, children] of [[100, 0], [0, 100], [-1, 2], [1.5, 0], [1, Number.NaN]]) {
      expect(() => Entry.create({ id: 'e', adults, children, recordedAt: T }))
        .toThrow(new ValidationError('Counts must be integers from 0 to 99'))
    }
  })

  it('isValidEntryGroup: the same rule as create, as a predicate for the read side', () => {
    expect(MAX_ENTRY_COUNT).toBe(99)
    expect(isValidEntryGroup(2, 1)).toBe(true)
    expect(isValidEntryGroup(0, 1)).toBe(true)
    expect(isValidEntryGroup(99, 99)).toBe(true)
    for (const [adults, children] of [[0, 0], [100, 0], [0, 100], [-1, 2], [1.5, 0], [1, Number.NaN]]) {
      expect(isValidEntryGroup(adults, children)).toBe(false)
    }
  })
})
