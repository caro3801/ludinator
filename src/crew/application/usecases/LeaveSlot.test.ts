import { describe, it, expect } from 'vitest'
import { LeaveSlot } from './LeaveSlot'
import { VolunteerUnassigned } from '../../domain/events'
import { ValidationError } from '../../domain/errors/ValidationError'

const W = { day: 'samedi', startTime: '19:00', endTime: '21:00' }
const schedule = {
  id: 's', editionId: 'e',
  assignments: [
    { id: 'a1', volunteerId: 'lea', slotId: 'bar', window: W },
    { id: 'a2', volunteerId: 'tom', slotId: 'bar', window: W },
    { id: 'a3', volunteerId: 'tom', slotId: 'accueil', window: W },
  ],
}

describe('LeaveSlot', () => {
  it('removes only the volunteer\'s assignment on that slot', () => {
    const event = new LeaveSlot().execute({ volunteerId: 'tom', slotId: 'bar', schedule })
    expect(event).toBeInstanceOf(VolunteerUnassigned)
    const out = event.payload as typeof schedule
    expect(out.assignments.map(a => a.id)).toEqual(['a1', 'a3'])
  })

  it('refuses when the volunteer is not on the slot', () => {
    expect(() => new LeaveSlot().execute({ volunteerId: 'ines', slotId: 'bar', schedule })).toThrow(new ValidationError('not assigned'))
  })
})
