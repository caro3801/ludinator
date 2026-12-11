import { VolunteerPresenceSet } from '../../domain/events'
import { ValidationError } from '../../domain/errors/ValidationError'
import { assertValidPresence, type Presence } from '../../domain/model/Presence'
import type { VolunteerId } from '../../../shared/types'

interface SetVolunteerPresenceParams {
  volunteerId: VolunteerId
  day: string
  presence: Presence
  volunteers: readonly { id: VolunteerId; name: string }[]
}

/** Records a volunteer's presence for one day (an indication: it never blocks an assignment). */
export class SetVolunteerPresence {
  execute({ volunteerId, day, presence, volunteers }: SetVolunteerPresenceParams): VolunteerPresenceSet {
    if (!volunteers.some(v => v.id === volunteerId)) {
      throw new ValidationError(`Volunteer not found: ${volunteerId}`)
    }
    const normalizedDay = day.trim().toLowerCase()
    if (normalizedDay === '') throw new ValidationError('Day is required')
    assertValidPresence(presence)
    return new VolunteerPresenceSet({ volunteerId, day: normalizedDay, presence })
  }
}
