import { describe, it, expect } from 'vitest'
import { DeleteActivity } from './DeleteActivity'
import { ActivityDeleted } from '../../domain/events'
import { Activity } from '../../domain/model/Activity'
import { TimeWindow } from '../../domain/model/TimeWindow'

describe('DeleteActivity', () => {
  const quiz = () => {
    const activity = Activity.create('Quiz')
    activity.addSlot(new TimeWindow('samedi', '10:00', '12:00')).addRegistration('a', 'Ana')
    activity.addSlot(new TimeWindow('samedi', '14:00', '16:00')).addRegistration('b', 'Bob')
    return activity
  }

  it('emits ActivityDeleted and reports the registrations leaving with the activity', () => {
    const activity = quiz()
    const { event, registrationIds } = new DeleteActivity().execute({ activity: activity.toJSON(), expectedRegistrationIds: ['b', 'a'] })
    expect(event).toBeInstanceOf(ActivityDeleted)
    expect((event.payload as { activityId: string }).activityId).toBe(activity.id)
    expect(registrationIds).toEqual(['a', 'b'])
  })

  it('refuses when the registrations differ from those seen when the deletion was decided', () => {
    expect(() => new DeleteActivity().execute({ activity: quiz().toJSON(), expectedRegistrationIds: ['a'] })).toThrow('Registrations changed')
  })
})
