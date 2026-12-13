import { describe, it, expect } from 'vitest'
import { UpdateActivityLocation } from './UpdateActivityLocation'
import { ActivityLocationUpdated } from '../../domain/events'
import { Activity } from '../../domain/model/Activity'

const quiz = () => Activity.create('Quiz').toJSON()

describe('UpdateActivityLocation', () => {
  it('emits ActivityLocationUpdated with the trimmed location', () => {
    const event = new UpdateActivityLocation().execute({ activity: quiz(), location: '  Salle B ' })
    expect(event).toBeInstanceOf(ActivityLocationUpdated)
    expect(event.payload.location).toBe('Salle B')
  })

  it('an empty location becomes null', () => {
    expect(new UpdateActivityLocation().execute({ activity: quiz(), location: ' ' }).payload.location).toBeNull()
  })

  it('refuses more than 120 characters', () => {
    expect(() => new UpdateActivityLocation().execute({ activity: quiz(), location: 'x'.repeat(121) })).toThrow()
  })
})
