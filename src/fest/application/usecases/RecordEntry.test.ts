import { describe, it, expect } from 'vitest'
import { RecordEntry } from './RecordEntry'
import { EntryRecorded } from '../../domain/events'

const NOW = Date.UTC(2026, 6, 4, 14, 32)
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const base = { entries: [], entryId: 'e-1', adults: 2, children: 1, recordedAt: NOW - MINUTE, now: NOW, lastResetAt: null }

describe('RecordEntry', () => {
  it('emits EntryRecorded on the entries aggregate, at the time of the command', () => {
    const event = new RecordEntry().execute(base)
    expect(event).toBeInstanceOf(EntryRecorded)
    expect(event.aggregateId).toBe('entries')
    expect(event.payload).toEqual({ entryId: 'e-1', adults: 2, children: 1, recordedAt: NOW - MINUTE })
    expect(event.occurredAt).toBe(new Date(NOW).toISOString())
  })

  it('a click time more than 5 minutes ahead of the server becomes the server time', () => {
    expect(new RecordEntry().execute({ ...base, recordedAt: NOW + 120 * MINUTE }).payload.recordedAt).toBe(NOW)
    expect(new RecordEntry().execute({ ...base, recordedAt: NOW + 5 * MINUTE + 1 }).payload.recordedAt).toBe(NOW)
  })

  it('a click time up to 5 minutes ahead is kept', () => {
    expect(new RecordEntry().execute({ ...base, recordedAt: NOW + 4 * MINUTE }).payload.recordedAt).toBe(NOW + 4 * MINUTE)
    expect(new RecordEntry().execute({ ...base, recordedAt: NOW + 5 * MINUTE }).payload.recordedAt).toBe(NOW + 5 * MINUTE)
  })

  it('a click time up to 12 hours behind the server is kept', () => {
    expect(new RecordEntry().execute({ ...base, recordedAt: NOW - 12 * HOUR }).payload.recordedAt).toBe(NOW - 12 * HOUR)
  })

  it('a click time more than 12 hours behind the server becomes the server time', () => {
    expect(new RecordEntry().execute({ ...base, recordedAt: NOW - 12 * HOUR - 1 }).payload.recordedAt).toBe(NOW)
    expect(new RecordEntry().execute({ ...base, recordedAt: 0 }).payload.recordedAt).toBe(NOW)
  })

  it('a rehearsal entry queued more than 12 hours ago is refused after a later reset, not counted at the server time', () => {
    expect(() => new RecordEntry().execute({ ...base, recordedAt: NOW - 20 * HOUR, lastResetAt: NOW - 10 * HOUR }))
      .toThrow('Entry recorded before the last reset')
  })

  it('after a reset, a 1970 click time is refused (reset check on the phone time first)', () => {
    expect(() => new RecordEntry().execute({ ...base, recordedAt: 0, lastResetAt: NOW - 60 * MINUTE }))
      .toThrow('Entry recorded before the last reset')
  })

  it('a click after a reset older than 12 hours but more than 12 hours behind the server counts at the server time', () => {
    expect(new RecordEntry().execute({ ...base, recordedAt: NOW - 20 * HOUR, lastResetAt: NOW - 30 * HOUR }).payload.recordedAt).toBe(NOW)
  })

  it('still refuses a click between now - 12 hours and the last reset', () => {
    const R = NOW - 2 * HOUR
    expect(() => new RecordEntry().execute({ ...base, recordedAt: NOW - 3 * HOUR, lastResetAt: R }))
      .toThrow('Entry recorded before the last reset')
  })

  it('refuses a click before the last reset; one at the reset itself is kept', () => {
    const R = NOW - 60 * MINUTE
    expect(() => new RecordEntry().execute({ ...base, recordedAt: R - 1, lastResetAt: R }))
      .toThrow('Entry recorded before the last reset')
    expect(new RecordEntry().execute({ ...base, recordedAt: R, lastResetAt: R }).payload.recordedAt).toBe(R)
  })

  it('refuses an entryId already known', () => {
    const entries = [{ id: 'e-1', adults: 1, children: 0, recordedAt: NOW - 2 * MINUTE }]
    expect(() => new RecordEntry().execute({ ...base, entries })).toThrow('Entry already exists')
  })

  it('refuses an empty group and counts out of range', () => {
    expect(() => new RecordEntry().execute({ ...base, adults: 0, children: 0 })).toThrow('An entry counts at least one person')
    expect(() => new RecordEntry().execute({ ...base, adults: 100 })).toThrow('Counts must be integers from 0 to 99')
  })
})
