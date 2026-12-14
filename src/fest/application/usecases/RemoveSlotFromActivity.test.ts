import { describe, it, expect } from 'vitest'
import { RemoveSlotFromActivity } from './RemoveSlotFromActivity'
import { SlotRemovedFromActivity } from '../../domain/events'
import { Activity } from '../../domain/model/Activity'
import { TimeWindow } from '../../domain/model/TimeWindow'

describe('RemoveSlotFromActivity', () => {
  it('removes the slot and reports the registrations leaving with it', () => {
    const activity = Activity.create('Quiz')
    const slot = activity.addSlot(new TimeWindow('samedi', '10:00', '12:00'))
    slot.addRegistration('a', 'Ana')
    const { event, registrationIds } = new RemoveSlotFromActivity().execute({ activity: activity.toJSON(), slotId: slot.id, expectedRegistrationIds: ['a'] })
    expect(event).toBeInstanceOf(SlotRemovedFromActivity)
    expect(event.payload.slots).toHaveLength(0)
    expect(registrationIds).toEqual(['a'])
  })

  it('refuses an unknown slot', () => {
    expect(() => new RemoveSlotFromActivity().execute({ activity: Activity.create('Quiz').toJSON(), slotId: 'nope', expectedRegistrationIds: [] })).toThrow()
  })

  it('refuses when the registrations differ from those seen when the deletion was decided', () => {
    const activity = Activity.create('Quiz')
    const slot = activity.addSlot(new TimeWindow('samedi', '10:00', '12:00'))
    slot.addRegistration('a', 'Ana')
    const remove = (expectedRegistrationIds: string[]) =>
      new RemoveSlotFromActivity().execute({ activity: activity.toJSON(), slotId: slot.id, expectedRegistrationIds })
    expect(() => remove([])).toThrow('Registrations changed')
    expect(() => remove(['a', 'b'])).toThrow('Registrations changed')
  })
})
