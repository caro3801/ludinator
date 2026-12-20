import { Volunteer } from '../../domain/model/Volunteer'
import { AccountLinked } from '../../domain/events'
import { ValidationError } from '../../domain/errors/ValidationError'
import { assertNoHomonym } from '../../domain/model/homonym'
import type { AccountLink } from '../../domain/accounts/AccountLink'
import type { VolunteerId } from '../../../shared/types'

interface LinkAccountParams {
  accountId: string
  accountName: string
  /** Absent: a volunteer named after the account is created (refused if another volunteer has that name). */
  volunteerId?: VolunteerId
  volunteers: readonly { id: VolunteerId; name: string }[]
  accountLinks: readonly AccountLink[]
}

/**
 * Links a Keycloak account to a volunteer. An account linked elsewhere is moved;
 * a volunteer already linked to another account is refused.
 */
export class LinkAccount {
  execute({ accountId, accountName, volunteerId, volunteers, accountLinks }: LinkAccountParams): AccountLinked {
    if (volunteerId === undefined) {
      const newVolunteer = Volunteer.create(accountName).toJSON()
      assertNoHomonym(volunteers, newVolunteer.name)
      return new AccountLinked({ accountId, volunteerId: newVolunteer.id, newVolunteer })
    }
    if (!volunteers.some(v => v.id === volunteerId)) {
      throw new ValidationError(`Volunteer not found: ${volunteerId}`)
    }
    if (accountLinks.some(l => l.volunteerId === volunteerId && l.accountId !== accountId)) {
      throw new ValidationError(`Volunteer ${volunteerId} is already linked to another account`)
    }
    return new AccountLinked({ accountId, volunteerId })
  }
}
