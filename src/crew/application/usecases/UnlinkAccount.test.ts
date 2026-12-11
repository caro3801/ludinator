import { describe, it, expect } from 'vitest'
import { UnlinkAccount } from './UnlinkAccount'
import { AccountUnlinked } from '../../domain/events'
import { ValidationError } from '../../domain/errors/ValidationError'

describe('UnlinkAccount', () => {
  it('emits AccountUnlinked for a linked account', () => {
    const event = new UnlinkAccount().execute({
      accountId: 'kc-1', accountLinks: [{ accountId: 'kc-1', volunteerId: 'v1' }],
    })
    expect(event).toBeInstanceOf(AccountUnlinked)
    expect(event.aggregateId).toBe('kc-1')
    expect(event.payload).toEqual({ accountId: 'kc-1' })
  })

  it('refuses an account that is not linked', () => {
    expect(() => new UnlinkAccount().execute({
      accountId: 'kc-2', accountLinks: [{ accountId: 'kc-1', volunteerId: 'v1' }],
    })).toThrow(ValidationError)
  })
})
