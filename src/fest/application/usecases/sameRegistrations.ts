import { ValidationError } from '../../domain/errors/ValidationError'

/**
 * A deletion removes the registrations (and their names) the admin saw when deciding it. A deletion sent
 * late (offline queue, « Annuler » toast) must not take registrations made in the meantime.
 */
export function assertSameRegistrations(current: readonly string[], expected: readonly string[]): void {
  const seen = new Set(expected)
  if (current.length !== seen.size || current.some(id => !seen.has(id))) {
    throw new ValidationError('Registrations changed since the deletion was decided')
  }
}
