export type Role = 'admin' | 'staff'

export const ROLE_LABELS: Readonly<Record<Role, string>> = { admin: 'Admin', staff: 'Staff' }

export function roleFromClaims(claims: unknown): Role | null {
  if (typeof claims !== 'object' || claims === null) return null
  const access = (claims as { realm_access?: unknown }).realm_access
  if (typeof access !== 'object' || access === null) return null
  const roles = (access as { roles?: unknown }).roles
  if (!Array.isArray(roles)) return null
  if (roles.includes('admin')) return 'admin'
  if (roles.includes('staff')) return 'staff'
  return null
}
