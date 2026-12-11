import { roleFromClaims, type Role } from '../../../shared/auth/role'
import { displayNameFromClaims } from '../../../shared/auth/displayName'

export interface Identity {
  id: string
  name: string
  role: Role
  /** Token expiry, in milliseconds since epoch. */
  expiresAt: number
}

export function identityFromClaims(claims: unknown): Identity | null {
  const role = roleFromClaims(claims)
  if (role === null) return null
  const c = claims as { sub?: unknown; name?: unknown; preferred_username?: unknown; exp?: unknown }
  if (typeof c.sub !== 'string' || c.sub === '') return null
  if (typeof c.exp !== 'number' || !Number.isFinite(c.exp)) return null
  return { id: c.sub, name: displayNameFromClaims({ ...c, sub: c.sub }), role, expiresAt: c.exp * 1000 }
}
