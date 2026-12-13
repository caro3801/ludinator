import { Schedule } from '../../domain/model/Schedule'
import { SlotFullError } from '../../domain/errors/SlotFullError'
import { SlotId, VolunteerId } from '../../../shared/types'

/**
 * A volunteer may only join a slot still under its post's minimum.
 * A volunteer already on the slot is let through, so Schedule.assign reports 'already assigned' rather than 'slot-full'.
 */
export function ensureSlotHasRoom(schedule: Schedule, slotId: SlotId, volunteerId: VolunteerId, minVolunteers: number): void {
  const taken = schedule.getAssignmentsForSlot(slotId)
  if (taken.length >= minVolunteers && !taken.some(a => a.volunteerId === volunteerId)) throw new SlotFullError()
}
