import { describe, it, expect } from 'vitest'
import { RegisterToActivity } from './RegisterToActivity'
import { RegistrationAdded } from '../../domain/events'
import { Activity } from '../../domain/model/Activity'
import { TimeWindow } from '../../domain/model/TimeWindow'

type Reg = { id: string; waitlisted: boolean; promotedAt: string | null }
type ActivityJSON = { id: string; name: string; location: string | null; slots: { id: string; registrations: Reg[] }[] }

const regsOf = (payload: unknown): Reg[] => (payload as ActivityJSON).slots[0].registrations

describe('RegisterToActivity', () => {
  const makeActivity = (max: number | null = null): ActivityJSON => {
    const a = Activity.create('Quiz')
    a.addSlot(new TimeWindow('samedi', '10:00', '12:00'), { max })
    return a.toJSON() as ActivityJSON
  }

  it('emits RegistrationAdded with the registration, under the id chosen by the client', () => {
    const activity = makeActivity()
    const slotId = activity.slots[0].id
    const event = new RegisterToActivity().execute({ activity, slotId, registrationId: 'r-1', personName: 'Alice' })
    expect(event).toBeInstanceOf(RegistrationAdded)
    expect(regsOf(event.payload)).toEqual([{ id: 'r-1', slotId, waitlisted: false, promotedAt: null }])
  })

  it('never writes the name into the event', () => {
    const activity = makeActivity()
    const event = new RegisterToActivity().execute({ activity, slotId: activity.slots[0].id, registrationId: 'r-1', personName: 'Léa' })
    expect(JSON.stringify(event)).not.toContain('Léa')
  })

  it('waitlists once the slot is full', () => {
    let activity = makeActivity(1)
    const slotId = activity.slots[0].id
    activity = new RegisterToActivity().execute({ activity, slotId, registrationId: 'r-1', personName: 'Léa' }).payload as ActivityJSON
    const event = new RegisterToActivity().execute({ activity, slotId, registrationId: 'r-2', personName: 'Tom' })
    expect(regsOf(event.payload).map(r => r.waitlisted)).toEqual([false, true])
  })

  it('refuses a registration id already known in the activity', () => {
    const a = Activity.create('Quiz')
    a.addSlot(new TimeWindow('samedi', '10:00', '12:00')).addRegistration('r-1', 'Léa')
    const other = a.addSlot(new TimeWindow('samedi', '14:00', '16:00'))
    expect(() => new RegisterToActivity().execute({ activity: a.toJSON(), slotId: other.id, registrationId: 'r-1', personName: 'Tom' }))
      .toThrow('Registration already exists')
  })

  it('throws when slot not found', () => {
    const activity = makeActivity()
    expect(() => new RegisterToActivity().execute({ activity, slotId: 'bad', registrationId: 'r-1', personName: 'Alice' })).toThrow()
  })

  it('throws when name is empty', () => {
    const activity = makeActivity()
    expect(() => new RegisterToActivity().execute({ activity, slotId: activity.slots[0].id, registrationId: 'r-1', personName: '' })).toThrow()
  })
})
