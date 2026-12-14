import { describe, it, expect } from 'vitest'
import { UpdateRegistration } from './UpdateRegistration'
import { RegistrationUpdated } from '../../domain/events'
import { Activity } from '../../domain/model/Activity'
import { TimeWindow } from '../../domain/model/TimeWindow'

describe('UpdateRegistration', () => {
  const withAlice = () => {
    const a = Activity.create('Quiz')
    const slot = a.addSlot(new TimeWindow('samedi', '10:00', '12:00'))
    slot.addRegistration('r-1', 'Alice')
    return { activity: a.toJSON(), slotId: slot.id }
  }

  it('emits RegistrationUpdated with an unchanged, name-free snapshot', () => {
    const { activity, slotId } = withAlice()
    const event = new UpdateRegistration().execute({ activity, slotId, registrationId: 'r-1', personName: 'Alice M.' })
    expect(event).toBeInstanceOf(RegistrationUpdated)
    expect(event.payload).toEqual(activity)
    expect(JSON.stringify(event)).not.toContain('Alice')
  })

  it('still validates the name and the registration', () => {
    const { activity, slotId } = withAlice()
    expect(() => new UpdateRegistration().execute({ activity, slotId, registrationId: 'r-1', personName: '  ' })).toThrow()
    expect(() => new UpdateRegistration().execute({ activity, slotId, registrationId: 'nope', personName: 'Bob' })).toThrow()
  })
})
