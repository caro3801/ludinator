import { Activity } from '../../domain/model/Activity'
import { ActivityDeleted } from '../../domain/events'
import { ActivityId, RegistrationId } from '../../../shared/types'
import { assertSameRegistrations } from './sameRegistrations'

interface DeleteActivityParams {
  activity: { id: ActivityId, name: string, location: string | null, slots: unknown[] }
  /** The registrations of the activity when the admin decided the deletion. */
  expectedRegistrationIds: readonly RegistrationId[]
}

export class DeleteActivity {
  /** The event, and the ids of the registrations leaving with the activity (their names go with them). */
  execute({ activity: activityData, expectedRegistrationIds }: DeleteActivityParams): { event: ActivityDeleted, registrationIds: RegistrationId[] } {
    const activity = Activity.fromJSON(activityData)
    const registrationIds = activity.slots.flatMap(slot => slot.registrations.map(r => r.id))
    assertSameRegistrations(registrationIds, expectedRegistrationIds)
    return { event: new ActivityDeleted({ activityId: activity.id }), registrationIds }
  }
}
