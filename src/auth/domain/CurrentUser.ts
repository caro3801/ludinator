import { roleFromClaims, type Role } from '../../shared/auth/role'
import { displayNameFromClaims } from '../../shared/auth/displayName'

export interface CurrentUser {
  id: string
  name: string
  role: Role
  /** Link to a volunteer record; left empty until the account ↔ volunteer plan. */
  volunteerId?: string
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value !== ''
}

/** Same rule as the server's `identityFromClaims` (shared `displayNameFromClaims`), minus `exp`. */
export function currentUserFromClaims(claims: unknown): CurrentUser | null {
  const role = roleFromClaims(claims)
  if (role === null) return null
  const c = claims as { sub?: unknown; name?: unknown; preferred_username?: unknown }
  if (!nonEmpty(c.sub)) return null
  return { id: c.sub, name: displayNameFromClaims({ ...c, sub: c.sub }), role }
}
