import { Volunteer } from '../../domain/model/Volunteer'
import { Schedule } from '../../domain/model/Schedule'
import { TimeWindow } from '../../domain/model/TimeWindow'
import { SlotWindows } from '../../domain/model/overlap'
import { ValidationError } from '../../domain/errors/ValidationError'
import { VolunteerMoved } from '../../domain/events'
import { ensureSlotHasRoom } from './ensureSlotHasRoom'
import { EditionId, VolunteerId, SlotId } from '../../../shared/types'

interface MoveToSlotParams {
  volunteer: { id: VolunteerId, name: string }
  fromSlotId: SlotId
  toSlot: { id: SlotId, window: { day: string, startTime: string, endTime: string } }
  toPost: { minVolunteers: number }
  schedule: { id: string, editionId: EditionId, assignments: { id: string, volunteerId: VolunteerId, slotId: SlotId }[] } | null
  windows: SlotWindows
  editionId: EditionId
}

/**
 * A volunteer swaps one of their slots for another in a single step: all or nothing.
 * Works on a copy of the schedule, so a refusal never leaves the volunteer on no slot at all.
 */
export class MoveToSlot {
  execute({ volunteer: volunteerData, fromSlotId, toSlot, toPost, schedule: scheduleData, windows }: MoveToSlotParams): VolunteerMoved {
    const volunteer = Volunteer.fromJSON(volunteerData)
    if (!scheduleData) throw new ValidationError('not assigned')
    const schedule = Schedule.fromJSON(scheduleData)
    const mine = schedule.getAssignmentsForSlot(fromSlotId).find(a => a.volunteerId === volunteer.id)
    if (!mine) throw new ValidationError('not assigned')
    if (fromSlotId === toSlot.id) throw new ValidationError('same slot')
    ensureSlotHasRoom(schedule, toSlot.id, volunteer.id, toPost.minVolunteers)
    // Once the origin assignment is gone, the overlap check only sees the volunteer's other slots.
    schedule.removeAssignment(mine.id)
    schedule.assign(volunteer, { id: toSlot.id, window: TimeWindow.fromJSON(toSlot.window) }, windows)
    return new VolunteerMoved({ volunteerId: volunteer.id, fromSlotId, toSlotId: toSlot.id, schedule: schedule.toJSON() })
  }
}
