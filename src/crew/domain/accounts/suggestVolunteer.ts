import type { VolunteerId } from '../../../shared/types'
import type { AccountLink } from './AccountLink'
import { normalizeName } from '../../../shared/text/normalizeName'

export function suggestVolunteerForAccount(
  accountName: string,
  volunteers: readonly { id: VolunteerId; name: string }[],
  links: readonly AccountLink[],
): VolunteerId | null {
  const target = normalizeName(accountName)
  const linked = new Set(links.map(link => link.volunteerId))
  const matches = volunteers.filter(v => !linked.has(v.id) && normalizeName(v.name) === target)
  return matches.length === 1 ? matches[0].id : null
}

export function linkedVolunteerId(links: readonly AccountLink[], accountId: string): VolunteerId | null {
  return links.find(link => link.accountId === accountId)?.volunteerId ?? null
}
