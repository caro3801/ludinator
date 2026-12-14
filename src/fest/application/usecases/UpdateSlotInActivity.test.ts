import { describe, it, expect } from 'vitest'
import { UpdateSlotInActivity } from './UpdateSlotInActivity'
import { SlotUpdatedInActivity } from '../../domain/events'
import { Activity } from '../../domain/model/Activity'
import { TimeWindow } from '../../domain/model/TimeWindow'

const DAYS = ['2026-07-04']
const NOW = '2026-07-04T13:00:00.000Z'

function setup(max: number | null) {
  const activity = Activity.create('Quiz')
  const slot = activity.addSlot(new TimeWindow('samedi', '10:00', '12:00'), { max })
  slot.addRegistration('a', 'Ana')
  slot.addRegistration('b', 'Bob')
  slot.addRegistration('c', 'Cléo')
  return { activity: activity.toJSON(), slotId: slot.id }
}
const params = { day: 'samedi', startTime: '10:00', endTime: '12:00', min: null, max: 2, editionDays: DAYS, now: NOW }

describe('UpdateSlotInActivity', () => {
  it('emits SlotUpdatedInActivity and promotes the waitlist when max is raised', () => {
    const { activity, slotId } = setup(2)
    const event = new UpdateSlotInActivity().execute({ activity, slotId, ...params, max: 3 })
    expect(event).toBeInstanceOf(SlotUpdatedInActivity)
    const slot = (event.payload.slots as { registrations: { waitlisted: boolean, promotedAt: string | null }[] }[])[0]
    expect(slot.registrations.map(r => r.waitlisted)).toEqual([false, false, false])
    expect(slot.registrations[2].promotedAt).toBe(NOW)
  })

  it('refuses a max below the registered count', () => {
    const { activity, slotId } = setup(null)
    expect(() => new UpdateSlotInActivity().execute({ activity, slotId, ...params, max: 2 })).toThrow('max below registered count')
  })

  it('refuses a day outside the festival', () => {
    const { activity, slotId } = setup(null)
    expect(() => new UpdateSlotInActivity().execute({ activity, slotId, ...params, max: null, day: 'lundi' })).toThrow()
  })

  it('without festival days (Crew reset) still changes the limits of a slot kept on its day, promoting the waitlist', () => {
    const { activity, slotId } = setup(2)
    const event = new UpdateSlotInActivity().execute({ activity, slotId, ...params, max: 3, editionDays: [] })
    const slot = (event.payload.slots as { registrations: { waitlisted: boolean }[] }[])[0]
    expect(slot.registrations.map(r => r.waitlisted)).toEqual([false, false, false])
  })

  it('without festival days, moving a slot to another day is refused', () => {
    const { activity, slotId } = setup(null)
    expect(() => new UpdateSlotInActivity().execute({ activity, slotId, ...params, max: null, day: 'dimanche', editionDays: [] }))
      .toThrow("Indique d'abord les jours du festival.")
  })
})
