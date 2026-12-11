import { describe, it, expect } from 'vitest'
import { validateCrewPayload } from './crewPayloads'
import { BadRequestError } from '../BadRequestError'

function rejects(action: string, payload: unknown): void {
  expect(() => validateCrewPayload(action, payload)).toThrow(BadRequestError)
}

describe('validateCrewPayload (account actions)', () => {
  it('accepts well-formed payloads', () => {
    expect(() => validateCrewPayload('LinkAccount', { accountId: 'kc-1', accountName: 'Léa', volunteerId: 'v1' })).not.toThrow()
    expect(() => validateCrewPayload('LinkAccount', { accountId: 'kc-1', accountName: 'Léa' })).not.toThrow()
    expect(() => validateCrewPayload('LinkAccount', { accountId: 'kc-1', accountName: '' })).not.toThrow()
    expect(() => validateCrewPayload('UnlinkAccount', { accountId: 'kc-1' })).not.toThrow()
  })

  it('rejects non-object payloads', () => {
    for (const payload of [null, undefined, 'x', 42, []]) {
      rejects('LinkAccount', payload)
      rejects('UnlinkAccount', payload)
    }
  })

  it('accountId must be a non-empty string', () => {
    for (const accountId of [undefined, 42, {}, '']) {
      rejects('LinkAccount', { accountId, accountName: 'Léa' })
      rejects('UnlinkAccount', { accountId })
    }
  })

  it('accountName must be a string', () => {
    for (const accountName of [undefined, null, 42, {}]) rejects('LinkAccount', { accountId: 'kc-1', accountName })
  })

  it('volunteerId, when present, must be a string', () => {
    for (const volunteerId of [null, 42, {}]) rejects('LinkAccount', { accountId: 'kc-1', accountName: 'Léa', volunteerId })
  })

  it('leaves the other crew actions alone', () => {
    expect(() => validateCrewPayload('CreateVolunteer', null)).not.toThrow()
  })
})
