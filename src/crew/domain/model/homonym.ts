import { normalizeName } from '../../../shared/text/normalizeName'
import { VolunteerAlreadyExistsError } from '../errors/VolunteerAlreadyExistsError'
import type { VolunteerId } from '../../../shared/types'

/**
 * Two volunteers cannot share a name, case, accents and spaces ignored. `exceptId` is the
 * volunteer being renamed: it may keep its own name with another case or accents.
 */
export function assertNoHomonym(
  volunteers: readonly { id: VolunteerId; name: string }[],
  name: string,
  exceptId?: VolunteerId,
): void {
  const wanted = normalizeName(name)
  if (volunteers.some(v => v.id !== exceptId && normalizeName(v.name) === wanted)) {
    throw new VolunteerAlreadyExistsError(name)
  }
}
