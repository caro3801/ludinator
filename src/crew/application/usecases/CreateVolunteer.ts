import { Volunteer } from '../../domain/model/Volunteer'
import { VolunteerCreated } from '../../domain/events'
import { assertNoHomonym } from '../../domain/model/homonym'
import type { VolunteerId } from '../../../shared/types'

export { VolunteerAlreadyExistsError } from '../../domain/errors/VolunteerAlreadyExistsError'

interface CreateVolunteerParams {
  name: string
  /** The projected volunteers (plain `{ id, name }`), for the homonym check. */
  volunteers: readonly { id: VolunteerId; name: string }[]
}

export class CreateVolunteer {
  execute({ name, volunteers }: CreateVolunteerParams): VolunteerCreated {
    const volunteer = Volunteer.create(name)
    assertNoHomonym(volunteers, volunteer.name.value)
    return new VolunteerCreated({ volunteer: volunteer.toJSON() })
  }
}
