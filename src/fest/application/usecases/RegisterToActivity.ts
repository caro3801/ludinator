import { Activity } from '../../domain/model/Activity'
import { RegistrationAdded } from '../../domain/events'
import { ValidationError } from '../../domain/errors/ValidationError'
import { ActivityId, FestSlotId, RegistrationId } from '../../../shared/types'

interface RegisterToActivityParams {
  activity: { id: ActivityId, name: string, location: string | null, slots: unknown[] }
  slotId: FestSlotId
  /** Chosen by the client, so a replayed command is recognised. */
  registrationId: RegistrationId
  personName: string
}

/**
 * Registers a person (registered if there is room, otherwise waitlisted).
 * The event never carries the name: the caller stores it in the names registry.
 */
export class RegisterToActivity {
  execute({ activity: activityData, slotId, registrationId, personName }: RegisterToActivityParams): RegistrationAdded {
    const activity = Activity.fromJSON(activityData)
    if (activity.hasRegistration(registrationId)) throw new ValidationError('Registration already exists')
    activity.findSlot(slotId).addRegistration(registrationId, personName)
    return new RegistrationAdded({ activity: activity.toJSON() })
  }
}
