import { Volunteer } from '../../domain/model/Volunteer'
import { VolunteerNameUpdated } from '../../domain/events'
import { assertNoHomonym } from '../../domain/model/homonym'
import { VolunteerId } from '../../../shared/types'

interface UpdateVolunteerNameParams {
  volunteer: { id: VolunteerId, name: string }
  name: string
  /** The projected volunteers, for the homonym check (the renamed volunteer itself is ignored). */
  volunteers: readonly { id: VolunteerId; name: string }[]
}

export class UpdateVolunteerName {
  execute({ volunteer: volunteerData, name, volunteers }: UpdateVolunteerNameParams): VolunteerNameUpdated {
    const volunteer = Volunteer.fromJSON(volunteerData)
    volunteer.updateName(name)
    assertNoHomonym(volunteers, volunteer.name.value, volunteer.id)
    return new VolunteerNameUpdated({ volunteer: volunteer.toJSON() })
  }
}
