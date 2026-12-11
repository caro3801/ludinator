import { describe, it, expect, beforeEach } from 'vitest'
import { Schedule } from './Schedule'
import { Volunteer } from './Volunteer'
import { Post } from './Post'
import { TimeWindow } from './TimeWindow'
import { ConflictError } from '../errors/ConflictError'
import { ValidationError } from '../errors/ValidationError'
import type { SlotWindows } from './overlap'

describe('Schedule', () => {
  let schedule: Schedule, alice: Volunteer, bob: Volunteer, accueil: Post

  beforeEach(() => {
    schedule = Schedule.create('edition-2024')
    alice = Volunteer.create('Alice')
    bob = Volunteer.create('Bob')
    accueil = Post.create('Accueil', 2)
  })

  it('assigns a volunteer to a slot', () => {
    const slot = accueil.addSlot(new TimeWindow('saturday', '09:00', '12:00'))
    const assignment = schedule.assign(alice, slot, new Map())
    expect(assignment.volunteerId).toBe(alice.id)
    expect(assignment.slotId).toBe(slot.id)
  })

  it('refuses an overlapping assignment and adds nothing', () => {
    const slot1 = accueil.addSlot(new TimeWindow('saturday', '09:00', '12:00'))
    const bar = Post.create('Bar', 1)
    const slot2 = bar.addSlot(new TimeWindow('saturday', '11:00', '14:00'))
    const windows: SlotWindows = new Map([[slot1.id, slot1.window], [slot2.id, slot2.window]])

    schedule.assign(alice, slot1, windows)
    expect(() => schedule.assign(alice, slot2, windows)).toThrow(ConflictError)
    expect(schedule.getAssignmentsForVolunteer(alice.id)).toHaveLength(1)
  })

  it('refuses assigning the same volunteer twice on the same slot', () => {
    const slot = accueil.addSlot(new TimeWindow('saturday', '09:00', '12:00'))
    const windows: SlotWindows = new Map([[slot.id, slot.window]])
    schedule.assign(alice, slot, windows)
    expect(() => schedule.assign(alice, slot, windows)).toThrow(new ValidationError('already assigned'))
    expect(schedule.getAssignmentsForVolunteer(alice.id)).toHaveLength(1)
  })

  it('checks overlap against the current slot window, not the stored copy', () => {
    const slot1 = accueil.addSlot(new TimeWindow('saturday', '10:00', '12:00'))
    schedule.assign(alice, slot1, new Map([[slot1.id, slot1.window]]))
    // slot1 later moved to 18:00-20:00
    const moved = new Map([[slot1.id, new TimeWindow('saturday', '18:00', '20:00')]])
    const bar = Post.create('Bar', 1)
    const slot2 = bar.addSlot(new TimeWindow('saturday', '19:00', '21:00'))
    expect(() => schedule.assign(alice, slot2, moved)).toThrow(ConflictError)
  })

  it('allows same volunteer on non-overlapping slots', () => {
    const slot1 = accueil.addSlot(new TimeWindow('saturday', '09:00', '12:00'))
    const bar = Post.create('Bar', 1)
    const slot2 = bar.addSlot(new TimeWindow('saturday', '12:00', '15:00'))
    expect(() => {
      schedule.assign(alice, slot1, new Map())
      schedule.assign(alice, slot2, new Map())
    }).not.toThrow()
  })

  it('allows two different volunteers on the same slot', () => {
    const slot = accueil.addSlot(new TimeWindow('saturday', '09:00', '12:00'))
    expect(() => {
      schedule.assign(alice, slot, new Map())
      schedule.assign(bob, slot, new Map())
    }).not.toThrow()
  })

  it('returns all assignments for a volunteer', () => {
    const slot1 = accueil.addSlot(new TimeWindow('saturday', '09:00', '12:00'))
    const bar = Post.create('Bar', 1)
    const slot2 = bar.addSlot(new TimeWindow('sunday', '10:00', '13:00'))
    schedule.assign(alice, slot1, new Map())
    schedule.assign(alice, slot2, new Map())
    expect(schedule.getAssignmentsForVolunteer(alice.id)).toHaveLength(2)
  })

  describe('removeAssignmentsForSlot', () => {
    it('removes all assignments for a given slot', () => {
      const slot = accueil.addSlot(new TimeWindow('saturday', '09:00', '12:00'))
      schedule.assign(alice, slot, new Map())
      schedule.assign(bob, slot, new Map())

      schedule.removeAssignmentsForSlot(slot.id)

      expect(schedule.getAssignmentsForSlot(slot.id)).toHaveLength(0)
    })

    it('does not affect assignments for other slots', () => {
      const slot1 = accueil.addSlot(new TimeWindow('saturday', '09:00', '12:00'))
      const slot2 = accueil.addSlot(new TimeWindow('saturday', '14:00', '17:00'))
      schedule.assign(alice, slot1, new Map())
      schedule.assign(bob, slot2, new Map())

      schedule.removeAssignmentsForSlot(slot1.id)

      expect(schedule.getAssignmentsForSlot(slot2.id)).toHaveLength(1)
    })
  })

  describe('getConflicts', () => {
    it('returns empty array when no conflicts', () => {
      const slot1 = accueil.addSlot(new TimeWindow('saturday', '09:00', '12:00'))
      const slot2 = accueil.addSlot(new TimeWindow('saturday', '14:00', '17:00'))
      schedule.assign(alice, slot1, new Map())
      schedule.assign(alice, slot2, new Map())
      expect(schedule.getConflicts()).toHaveLength(0)
    })

    it('returns a conflict when a volunteer has overlapping slots', () => {
      const slot1 = accueil.addSlot(new TimeWindow('saturday', '09:00', '12:00'))
      const bar = Post.create('Bar', 1)
      const slot2 = bar.addSlot(new TimeWindow('saturday', '11:00', '14:00'))
      schedule.assign(alice, slot1, new Map())
      schedule.assign(alice, slot2, new Map())

      const conflicts = schedule.getConflicts()
      expect(conflicts).toHaveLength(1)
      expect(conflicts[0].volunteerId).toBe(alice.id)
      expect([conflicts[0].slotIdA, conflicts[0].slotIdB]).toContain(slot1.id)
      expect([conflicts[0].slotIdA, conflicts[0].slotIdB]).toContain(slot2.id)
    })

    it('does not flag conflicts between different volunteers', () => {
      const slot = accueil.addSlot(new TimeWindow('saturday', '09:00', '12:00'))
      schedule.assign(alice, slot, new Map())
      schedule.assign(bob, slot, new Map())
      expect(schedule.getConflicts()).toHaveLength(0)
    })
  })
})
