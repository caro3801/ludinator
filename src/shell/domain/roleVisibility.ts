/** Same values as the shared `Role`; restated here because the shell domain imports nothing outside itself. */
export type Role = 'admin' | 'staff'

/** Roles that may see an element, by the value of its `data-requires-role`. */
const ALLOWED: Readonly<Record<string, readonly Role[]>> = {
  admin: ['admin'],
  staff: ['admin', 'staff'],
}

/** `required` is the element's `data-requires-role` (null when absent). An unknown requirement hides it. */
export function isAllowed(required: string | null, role: Role): boolean {
  if (required === null) return true
  return Object.hasOwn(ALLOWED, required) && ALLOWED[required]!.includes(role)
}
