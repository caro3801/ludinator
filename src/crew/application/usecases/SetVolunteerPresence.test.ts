import { describe, it, expect } from 'vitest'
import { SetVolunteerPresence } from './SetVolunteerPresence'
import { VolunteerPresenceSet } from '../../domain/events'
import { ValidationError } from '../../domain/errors/ValidationError'

const VOLUNTEERS = [{ id: 'v1', name: 'Léa Martin' }]

describe('SetVolunteerPresence', () => {
  it('returns VolunteerPresenceSet with the day lowercased', () => {
    const event = new SetVolunteerPresence().execute({
      volunteerId: 'v1', day: 'Samedi', presence: { kind: 'absent' }, volunteers: VOLUNTEERS,
    })
    expect(event).toBeInstanceOf(VolunteerPresenceSet)
    expect(event.aggregateId).toBe('v1')
    expect(event.payload).toEqual({ volunteerId: 'v1', day: 'samedi', presence: { kind: 'absent' } })
  })

  it('keeps a valid range', () => {
    const event = new SetVolunteerPresence().execute({
      volunteerId: 'v1', day: 'samedi', presence: { kind: 'range', from: '14:00', to: '17:00' }, volunteers: VOLUNTEERS,
    })
    expect(event.payload.presence).toEqual({ kind: 'range', from: '14:00', to: '17:00' })
  })

  it('refuses an unknown volunteer', () => {
    expect(() => new SetVolunteerPresence().execute({
      volunteerId: 'x', day: 'samedi', presence: { kind: 'allDay' }, volunteers: VOLUNTEERS,
    })).toThrow(ValidationError)
  })

  it('refuses a reversed range', () => {
    expect(() => new SetVolunteerPresence().execute({
      volunteerId: 'v1', day: 'samedi', presence: { kind: 'range', from: '17:00', to: '14:00' }, volunteers: VOLUNTEERS,
    })).toThrow(ValidationError)
  })

  it('refuses an empty day', () => {
    expect(() => new SetVolunteerPresence().execute({
      volunteerId: 'v1', day: '  ', presence: { kind: 'allDay' }, volunteers: VOLUNTEERS,
    })).toThrow(ValidationError)
  })
})
