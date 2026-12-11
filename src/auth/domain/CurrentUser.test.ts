import { describe, it, expect } from 'vitest'
import { currentUserFromClaims } from './CurrentUser'

const staff = { realm_access: { roles: ['staff'] } }

describe('currentUserFromClaims', () => {
  it('builds the user from sub, name and role', () => {
    expect(currentUserFromClaims({ sub: 'u1', name: 'Sam Staff', ...staff }))
      .toEqual({ id: 'u1', name: 'Sam Staff', role: 'staff' })
  })
  it('lets admin win over staff', () => {
    expect(currentUserFromClaims({ sub: 'u1', name: 'C', realm_access: { roles: ['staff', 'admin'] } })?.role)
      .toBe('admin')
  })
  it('falls back to preferred_username, then sub', () => {
    expect(currentUserFromClaims({ sub: 'u1', name: '', preferred_username: 'sam', ...staff })?.name).toBe('sam')
    expect(currentUserFromClaims({ sub: 'u1', preferred_username: '', ...staff })?.name).toBe('u1')
  })
  it('needs no exp claim', () => {
    expect(currentUserFromClaims({ sub: 'u1', ...staff })).not.toBeNull()
  })
  it('returns null without role or sub', () => {
    expect(currentUserFromClaims({ sub: 'u1', realm_access: { roles: [] } })).toBeNull()
    expect(currentUserFromClaims({ sub: '', ...staff })).toBeNull()
    expect(currentUserFromClaims({ ...staff })).toBeNull()
    expect(currentUserFromClaims(undefined)).toBeNull()
    expect(currentUserFromClaims('x')).toBeNull()
  })
})
