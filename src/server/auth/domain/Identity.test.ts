import { describe, it, expect } from 'vitest'
import { identityFromClaims } from './Identity'

const staff = { realm_access: { roles: ['staff'] } }

describe('identityFromClaims', () => {
  it('builds an identity with expiry in ms', () => {
    expect(identityFromClaims({ sub: 'u1', name: 'Sam Staff', exp: 100, ...staff }))
      .toEqual({ id: 'u1', name: 'Sam Staff', role: 'staff', expiresAt: 100_000 })
  })
  it('falls back to preferred_username', () => {
    expect(identityFromClaims({ sub: 'u1', preferred_username: 'sam', exp: 1, ...staff })?.name).toBe('sam')
  })
  it('skips an empty preferred_username, like the client', () => {
    expect(identityFromClaims({ sub: 'u1', preferred_username: '', exp: 1, ...staff })?.name).toBe('u1')
  })
  it('returns null without role, sub or exp', () => {
    expect(identityFromClaims({ sub: 'u1', exp: 1, realm_access: { roles: [] } })).toBeNull()
    expect(identityFromClaims({ exp: 1, ...staff })).toBeNull()
    expect(identityFromClaims({ sub: 'u1', ...staff })).toBeNull()
    expect(identityFromClaims('x')).toBeNull()
  })
})
