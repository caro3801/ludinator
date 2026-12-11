import { describe, it, expect } from 'vitest'
import { ConflictError, conflictingVolunteerId } from './ConflictError'

describe('conflictingVolunteerId', () => {
  it('recovers the volunteer id from a ConflictError message', () => {
    const error = new ConflictError('vol-42', { day: 'samedi', startTime: '18:00', endTime: '20:00' })
    expect(conflictingVolunteerId(error.message)).toBe('vol-42')
  })

  it('recovers a uuid-like id', () => {
    const id = '3f2b8c1e-9d4a-4c55-8a10-0b6f7e2d1a99'
    expect(conflictingVolunteerId(new ConflictError(id, { day: 'dimanche', startTime: '09:00', endTime: '10:00' }).message)).toBe(id)
  })

  it('returns null for an unrelated message', () => {
    expect(conflictingVolunteerId('Slot not found: x')).toBeNull()
    expect(conflictingVolunteerId('')).toBeNull()
  })
})
