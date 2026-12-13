import { describe, it, expect } from 'vitest'
import { CancelRegistration } from './CancelRegistration'
import { RegistrationCancelled } from '../../domain/events'
import { Activity } from '../../domain/model/Activity'
import { TimeWindow } from '../../domain/model/TimeWindow'

type Reg = { id: string; waitlisted: boolean; promotedAt: string | null }
type ActivityJSON = { id: string; name: string; location: string | null; slots: { id: string; registrations: Reg[] }[] }

const NOW = '2026-07-04T13:10:00.000Z'

describe('CancelRegistration', () => {
  const fullSlot = (): { activity: ActivityJSON; slotId: string } => {
    const a = Activity.create('Tournoi')
    const slot = a.addSlot(new TimeWindow('samedi', '15:00', '17:00'), { max: 2 })
    slot.addRegistration('lea', 'Léa')
    slot.addRegistration('tom', 'Tom')
    slot.addRegistration('ines', 'Inès')
    slot.addRegistration('noe', 'Noé')
    return { activity: a.toJSON() as ActivityJSON, slotId: slot.id }
  }

  it('emits RegistrationCancelled with the registration removed', () => {
    const { activity, slotId } = fullSlot()
    const event = new CancelRegistration().execute({ activity, slotId, registrationId: 'noe', now: NOW })
    expect(event).toBeInstanceOf(RegistrationCancelled)
    expect((event.payload as ActivityJSON).slots[0].registrations.map(r => r.id)).toEqual(['lea', 'tom', 'ines'])
  })

  it('promotes the first waitlisted person in the same event, at the given time', () => {
    const { activity, slotId } = fullSlot()
    const event = new CancelRegistration().execute({ activity, slotId, registrationId: 'tom', now: NOW })
    expect(event.occurredAt).toBe(NOW)
    expect((event.payload as ActivityJSON).slots[0].registrations).toEqual([
      { id: 'lea', slotId, waitlisted: false, promotedAt: null },
      { id: 'ines', slotId, waitlisted: false, promotedAt: NOW },
      { id: 'noe', slotId, waitlisted: true, promotedAt: null },
    ])
  })

  it('a waitlisted person leaving promotes nobody', () => {
    const { activity, slotId } = fullSlot()
    const event = new CancelRegistration().execute({ activity, slotId, registrationId: 'ines', now: NOW })
    expect((event.payload as ActivityJSON).slots[0].registrations.map(r => [r.id, r.waitlisted, r.promotedAt])).toEqual([
      ['lea', false, null], ['tom', false, null], ['noe', true, null],
    ])
  })

  it('refuses a registration that is not in the given slot', () => {
    const a = Activity.create('Tournoi')
    const samedi = a.addSlot(new TimeWindow('samedi', '15:00', '17:00'))
    const other = a.addSlot(new TimeWindow('samedi', '18:00', '19:00'))
    samedi.addRegistration('lea', 'Léa')
    expect(() => new CancelRegistration().execute({ activity: a.toJSON(), slotId: other.id, registrationId: 'lea', now: NOW }))
      .toThrow('Registration not found')
  })
})
