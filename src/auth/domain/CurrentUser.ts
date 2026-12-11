import { roleFromClaims, type Role } from '../../shared/auth/role'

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

/** Same rule as the server's `identityFromClaims`, minus `exp` (the client does not track expiry here). */
export function currentUserFromClaims(claims: unknown): CurrentUser | null {
  const role = roleFromClaims(claims)
  if (role === null) return null
  const c = claims as { sub?: unknown; name?: unknown; preferred_username?: unknown }
  if (!nonEmpty(c.sub)) return null
  const name = nonEmpty(c.name) ? c.name : nonEmpty(c.preferred_username) ? c.preferred_username : c.sub
  return { id: c.sub, name, role }
}
