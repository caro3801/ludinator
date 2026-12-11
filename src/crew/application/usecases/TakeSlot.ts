import { Volunteer } from '../../domain/model/Volunteer'
import { Schedule } from '../../domain/model/Schedule'
import { TimeWindow } from '../../domain/model/TimeWindow'
import { SlotWindows } from '../../domain/model/overlap'
import { SlotFullError } from '../../domain/errors/SlotFullError'
import { VolunteerAssigned } from '../../domain/events'
import { EditionId, VolunteerId, SlotId } from '../../../shared/types'

interface TakeSlotParams {
  volunteer: { id: VolunteerId, name: string }
  slot: { id: SlotId, window: { day: string, startTime: string, endTime: string } }
  post: { minVolunteers: number }
  schedule: { id: string, editionId: EditionId, assignments: { id: string, volunteerId: VolunteerId, slotId: SlotId }[] } | null
  windows: SlotWindows
  editionId: EditionId
}

/** A volunteer takes a slot themselves: refused when the slot is already at its minimum. */
export class TakeSlot {
  execute({ volunteer: volunteerData, slot, post, schedule: scheduleData, windows, editionId }: TakeSlotParams): VolunteerAssigned {
    const volunteer = Volunteer.fromJSON(volunteerData)
    const schedule = scheduleData ? Schedule.fromJSON(scheduleData) : Schedule.create(editionId)
    const taken = schedule.getAssignmentsForSlot(slot.id)
    // Already on the slot: let Schedule.assign report 'already assigned' rather than 'slot-full'.
    if (taken.length >= post.minVolunteers && !taken.some(a => a.volunteerId === volunteer.id)) throw new SlotFullError()
    schedule.assign(volunteer, { id: slot.id, window: TimeWindow.fromJSON(slot.window) }, windows)
    return new VolunteerAssigned({ schedule: schedule.toJSON() })
  }
}
