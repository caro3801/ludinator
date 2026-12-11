import { describe, it, expect } from 'vitest'
import { displayNameFromClaims } from './displayName'

describe('displayNameFromClaims', () => {
  it('prefers name', () => {
    expect(displayNameFromClaims({ sub: 'u1', name: 'Sam Staff', preferred_username: 'sam' })).toBe('Sam Staff')
  })
  it('falls back to preferred_username, then sub', () => {
    expect(displayNameFromClaims({ sub: 'u1', name: '', preferred_username: 'sam' })).toBe('sam')
    expect(displayNameFromClaims({ sub: 'u1', name: 42 })).toBe('u1')
  })
  it('skips an empty preferred_username', () => {
    expect(displayNameFromClaims({ sub: 'u1', preferred_username: '' })).toBe('u1')
  })
})
