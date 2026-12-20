import { ValidationError } from '../errors/ValidationError'
import { MAX_PERSON_NAME_LENGTH } from '../../../shared/text/personName'

export const VOLUNTEER_NAME_TOO_LONG = `Nom trop long (${MAX_PERSON_NAME_LENGTH} caractères maximum).`

/** Never exported: only the private factory below can skip validation. */
const STORED: unique symbol = Symbol('VolunteerName.stored')

export class VolunteerName {
  #value: string

  /** Validates new input: trimmed, runs of spaces collapsed, not empty, at most 100 characters. */
  constructor(value: string, origin?: typeof STORED) {
    if (origin === STORED) {
      this.#value = value
      return
    }
    const cleaned = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
    if (cleaned.length === 0) throw new ValidationError('Volunteer name must not be empty')
    if (cleaned.length > MAX_PERSON_NAME_LENGTH) throw new ValidationError(VOLUNTEER_NAME_TOO_LONG)
    this.#value = cleaned
  }

  get value(): string {
    return this.#value
  }

  /** Rebuilds a stored name without validating it, so an old log always replays. */
  static fromJSON(value: string): VolunteerName {
    return VolunteerName.#stored(value)
  }

  /** Stored names are trusted as they are. */
  static #stored(value: string): VolunteerName {
    return new VolunteerName(value, STORED)
  }
}
