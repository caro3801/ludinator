import { describe, it, expect } from 'vitest'
import { LinkAccount } from './LinkAccount'
import { AccountLinked } from '../../domain/events'
import { ValidationError } from '../../domain/errors/ValidationError'

const VOLUNTEERS = [{ id: 'v1', name: 'Léa Martin' }, { id: 'v2', name: 'Paul Durand' }]

describe('LinkAccount', () => {
  it('links an account to an existing volunteer, without newVolunteer', () => {
    const event = new LinkAccount().execute({
      accountId: 'kc-1', accountName: 'Léa Martin', volunteerId: 'v1',
      volunteers: VOLUNTEERS, accountLinks: [],
    })
    expect(event).toBeInstanceOf(AccountLinked)
    expect(event.aggregateId).toBe('kc-1')
    expect(event.payload).toEqual({ accountId: 'kc-1', volunteerId: 'v1' })
    expect(event.payload).not.toHaveProperty('newVolunteer')
  })

  it('without volunteerId, creates a volunteer named after the account and links it in the same event', () => {
    const event = new LinkAccount().execute({
      accountId: 'kc-1', accountName: '  Léa Martin ', volunteers: VOLUNTEERS, accountLinks: [],
    })
    expect(event.payload.newVolunteer?.name).toBe('Léa Martin')
    expect(event.payload.newVolunteer?.id).toBeTruthy()
    expect(event.payload.volunteerId).toBe(event.payload.newVolunteer?.id)
    expect(VOLUNTEERS.map(v => v.id)).not.toContain(event.payload.volunteerId)
  })

  it('refuses a volunteer already linked to another account', () => {
    expect(() => new LinkAccount().execute({
      accountId: 'kc-2', accountName: 'Léa Martin', volunteerId: 'v1',
      volunteers: VOLUNTEERS, accountLinks: [{ accountId: 'kc-1', volunteerId: 'v1' }],
    })).toThrow(ValidationError)
  })

  it('accepts relinking the same account to the same volunteer', () => {
    const event = new LinkAccount().execute({
      accountId: 'kc-1', accountName: 'Léa Martin', volunteerId: 'v1',
      volunteers: VOLUNTEERS, accountLinks: [{ accountId: 'kc-1', volunteerId: 'v1' }],
    })
    expect(event.payload).toEqual({ accountId: 'kc-1', volunteerId: 'v1' })
  })

  it('moves the link when the account was linked to another volunteer', () => {
    const event = new LinkAccount().execute({
      accountId: 'kc-1', accountName: 'Paul Durand', volunteerId: 'v2',
      volunteers: VOLUNTEERS, accountLinks: [{ accountId: 'kc-1', volunteerId: 'v1' }],
    })
    expect(event.payload).toEqual({ accountId: 'kc-1', volunteerId: 'v2' })
  })

  it('refuses an unknown volunteer', () => {
    expect(() => new LinkAccount().execute({
      accountId: 'kc-1', accountName: 'Léa Martin', volunteerId: 'inconnu',
      volunteers: VOLUNTEERS, accountLinks: [],
    })).toThrow(ValidationError)
  })

  it('refuses an empty accountName when no volunteerId is given', () => {
    for (const accountName of ['', '   ']) {
      expect(() => new LinkAccount().execute({
        accountId: 'kc-1', accountName, volunteers: VOLUNTEERS, accountLinks: [],
      })).toThrow(ValidationError)
    }
  })
})
