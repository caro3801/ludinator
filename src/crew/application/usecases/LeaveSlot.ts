import { Schedule } from '../../domain/model/Schedule'
import { ValidationError } from '../../domain/errors/ValidationError'
import { VolunteerUnassigned } from '../../domain/events'
import { EditionId, VolunteerId, SlotId } from '../../../shared/types'

interface LeaveSlotParams {
  volunteerId: VolunteerId
  slotId: SlotId
  schedule: { id: string, editionId: EditionId, assignments: { id: string, volunteerId: VolunteerId, slotId: SlotId }[] }
}

/** A volunteer withdraws from a slot they hold. */
export class LeaveSlot {
  execute({ volunteerId, slotId, schedule: scheduleData }: LeaveSlotParams): VolunteerUnassigned {
    const schedule = Schedule.fromJSON(scheduleData)
    const mine = schedule.getAssignmentsForSlot(slotId).find(a => a.volunteerId === volunteerId)
    if (!mine) throw new ValidationError('not assigned')
    schedule.removeAssignment(mine.id)
    return new VolunteerUnassigned({ schedule: schedule.toJSON() })
  }
}
