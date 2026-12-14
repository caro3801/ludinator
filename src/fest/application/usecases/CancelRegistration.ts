import { Activity } from '../../domain/model/Activity'
import { RegistrationCancelled } from '../../domain/events'
import { ActivityId, FestSlotId, RegistrationId } from '../../../shared/types'

interface CancelRegistrationParams {
  activity: { id: ActivityId, name: string, location: string | null, slots: unknown[] }
  slotId: FestSlotId
  registrationId: RegistrationId
  /** Time of the command: the time of any promotion, and of the event. */
  now: string
}

/** Removes a registration; a freed place promotes the waitlist within the same event. */
export class CancelRegistration {
  execute({ activity: activityData, slotId, registrationId, now }: CancelRegistrationParams): RegistrationCancelled {
    const activity = Activity.fromJSON(activityData)
    activity.findSlot(slotId).removeRegistration(registrationId, now)
    return new RegistrationCancelled({ activity: activity.toJSON(), occurredAt: now })
  }
}
