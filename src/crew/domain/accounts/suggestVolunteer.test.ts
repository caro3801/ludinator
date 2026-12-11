import { describe, it, expect } from 'vitest'
import { suggestVolunteerForAccount, linkedVolunteerId } from './suggestVolunteer'
import type { AccountLink } from './AccountLink'

describe('suggestVolunteerForAccount', () => {
  it('suggests the unlinked volunteer with the same normalized name', () => {
    expect(suggestVolunteerForAccount('Léa Martin', [{ id: 'v1', name: 'lea martin' }], [])).toBe('v1')
  })

  it('returns null when the volunteer is already linked', () => {
    const links: AccountLink[] = [{ accountId: 'a9', volunteerId: 'v1' }]
    expect(suggestVolunteerForAccount('Léa Martin', [{ id: 'v1', name: 'lea martin' }], links)).toBeNull()
  })

  it('returns null when several volunteers match', () => {
    const volunteers = [{ id: 'v1', name: 'Léa' }, { id: 'v2', name: 'Lea' }]
    expect(suggestVolunteerForAccount('Léa', volunteers, [])).toBeNull()
  })

  it('returns null when none match', () => {
    expect(suggestVolunteerForAccount('Léa', [{ id: 'v1', name: 'Paul' }], [])).toBeNull()
  })
})

describe('linkedVolunteerId', () => {
  const links: AccountLink[] = [{ accountId: 'a1', volunteerId: 'v1' }]

  it('returns the linked volunteer', () => {
    expect(linkedVolunteerId(links, 'a1')).toBe('v1')
  })

  it('returns null when the account is not linked', () => {
    expect(linkedVolunteerId(links, 'a2')).toBeNull()
  })
})
