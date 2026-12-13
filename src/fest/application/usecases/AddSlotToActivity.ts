import { Activity } from '../../domain/model/Activity'
import { TimeWindow } from '../../domain/model/TimeWindow'
import { SlotAddedToActivity } from '../../domain/events'
import { assertFestivalDay } from '../../../shared/edition/editionDays'
import { ActivityId, FestSlotId } from '../../../shared/types'

interface AddSlotToActivityParams {
  activity: { id: ActivityId, name: string, location: string | null, slots: unknown[] }
  day: string
  startTime: string
  endTime: string
  min?: number | null
  max?: number | null
  /** ISO dates of the festival days (shared with Crew). */
  editionDays: readonly string[]
}

export class AddSlotToActivity {
  execute({ activity: activityData, day, startTime, endTime, min = null, max = null, editionDays }: AddSlotToActivityParams): SlotAddedToActivity {
    const activity = Activity.fromJSON(activityData)
    const window = new TimeWindow(day, startTime, endTime)
    assertFestivalDay(editionDays, window.day)
    activity.addSlot(window, { min, max })
    return new SlotAddedToActivity({ activity: activity.toJSON() })
  }
}
