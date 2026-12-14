import { Activity } from '../../domain/model/Activity'
import { RegistrationUpdated } from '../../domain/events'
import { ActivityId, FestSlotId, RegistrationId } from '../../../shared/types'

interface UpdateRegistrationParams {
  activity: { id: ActivityId, name: string, location: string | null, slots: unknown[] }
  slotId: FestSlotId
  registrationId: RegistrationId
  personName: string
}

/**
 * Corrects a name. The snapshot is unchanged (names are not in the journal): the event only
 * traces the correction; the caller stores the new name in the names registry.
 */
export class UpdateRegistration {
  execute({ activity: activityData, slotId, registrationId, personName }: UpdateRegistrationParams): RegistrationUpdated {
    const activity = Activity.fromJSON(activityData)
    activity.findSlot(slotId).updateRegistration(registrationId, personName)
    return new RegistrationUpdated({ activity: activity.toJSON() })
  }
}
