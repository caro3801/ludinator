import { describe, it, expect } from 'vitest'
import { roleFromClaims, ROLE_LABELS } from './role'

describe('roleFromClaims', () => {
  it('lets admin win over staff', () => {
    expect(roleFromClaims({ realm_access: { roles: ['staff', 'admin'] } })).toBe('admin')
  })
  it('reads staff', () => {
    expect(roleFromClaims({ realm_access: { roles: ['staff'] } })).toBe('staff')
  })
  it('returns null for other roles or formats', () => {
    expect(roleFromClaims({ realm_access: { roles: ['offline_access'] } })).toBeNull()
    expect(roleFromClaims({ realm_access: { roles: 'admin' } })).toBeNull()
    expect(roleFromClaims({ realm_access: null })).toBeNull()
    expect(roleFromClaims({})).toBeNull()
    expect(roleFromClaims('x')).toBeNull()
    expect(roleFromClaims(null)).toBeNull()
  })
  it('labels roles', () => {
    expect(ROLE_LABELS).toEqual({ admin: 'Admin', staff: 'Staff' })
  })
})
