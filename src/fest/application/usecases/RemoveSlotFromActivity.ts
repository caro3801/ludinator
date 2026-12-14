import { Activity } from '../../domain/model/Activity'
import { SlotRemovedFromActivity } from '../../domain/events'
import { ActivityId, FestSlotId, RegistrationId } from '../../../shared/types'
import { assertSameRegistrations } from './sameRegistrations'

interface RemoveSlotFromActivityParams {
  activity: { id: ActivityId, name: string, location: string | null, slots: unknown[] }
  slotId: FestSlotId
  /** The registrations of the slot when the admin decided the deletion. */
  expectedRegistrationIds: readonly RegistrationId[]
}

export class RemoveSlotFromActivity {
  /** The event, and the ids of the registrations leaving with the slot (their names go with them). */
  execute({ activity: activityData, slotId, expectedRegistrationIds }: RemoveSlotFromActivityParams): { event: SlotRemovedFromActivity, registrationIds: RegistrationId[] } {
    const activity = Activity.fromJSON(activityData)
    const registrationIds = activity.findSlot(slotId).registrations.map(r => r.id)
    assertSameRegistrations(registrationIds, expectedRegistrationIds)
    activity.removeSlot(slotId)
    return { event: new SlotRemovedFromActivity({ activity: activity.toJSON() }), registrationIds }
  }
}
