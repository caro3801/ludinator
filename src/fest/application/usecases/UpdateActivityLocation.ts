import { Activity } from '../../domain/model/Activity'
import { ActivityLocationUpdated } from '../../domain/events'
import { ActivityId } from '../../../shared/types'

interface UpdateActivityLocationParams {
  activity: { id: ActivityId, name: string, location: string | null, slots: unknown[] }
  location: string | null
}

export class UpdateActivityLocation {
  execute({ activity: activityData, location }: UpdateActivityLocationParams): ActivityLocationUpdated {
    const activity = Activity.fromJSON(activityData)
    activity.updateLocation(location)
    return new ActivityLocationUpdated({ activity: activity.toJSON() })
  }
}
