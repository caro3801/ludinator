import { Activity } from '../../domain/model/Activity'
import { TimeWindow } from '../../domain/model/TimeWindow'
import { SlotUpdatedInActivity } from '../../domain/events'
import { assertFestivalDay } from '../../../shared/edition/editionDays'
import { ActivityId, FestSlotId } from '../../../shared/types'

interface UpdateSlotInActivityParams {
  activity: { id: ActivityId, name: string, location: string | null, slots: unknown[] }
  slotId: FestSlotId
  day: string
  startTime: string
  endTime: string
  min: number | null
  max: number | null
  /** ISO dates of the festival days (shared with Crew). */
  editionDays: readonly string[]
  /** Time of the command: the time of any promotion, and of the event. */
  now: string
}

/** Edits a slot; a raised or removed max promotes the waitlist within the same event. */
export class UpdateSlotInActivity {
  execute({ activity: activityData, slotId, day, startTime, endTime, min, max, editionDays, now }: UpdateSlotInActivityParams): SlotUpdatedInActivity {
    const activity = Activity.fromJSON(activityData)
    const window = new TimeWindow(day, startTime, endTime)
    // A slot kept on its day stays editable (limits) even when the festival days are gone (Crew reset).
    if (window.day !== activity.findSlot(slotId).window.day) assertFestivalDay(editionDays, window.day)
    activity.updateSlot(slotId, window, { min, max }, now)
    return new SlotUpdatedInActivity({ activity: activity.toJSON(), occurredAt: now })
  }
}
