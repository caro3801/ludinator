import { ValidationError } from '../errors/ValidationError'
import { MAX_PERSON_NAME_LENGTH } from '../../../shared/text/personName'

export const VOLUNTEER_NAME_TOO_LONG = `Nom trop long (${MAX_PERSON_NAME_LENGTH} caractères maximum).`

export class VolunteerName {
  #value: string

  /** Set only while fromJSON runs: stored names are trusted as they are, so an old log always replays. */
  static #replaying = false

  /** Validates new input: trimmed, runs of spaces collapsed, not empty, at most 100 characters. */
  constructor(value: string) {
    if (VolunteerName.#replaying) {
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

  /** Rebuilds a stored name without validating it. */
  static fromJSON(value: string): VolunteerName {
    VolunteerName.#replaying = true
    try {
      return new VolunteerName(value)
    } finally {
      VolunteerName.#replaying = false
    }
  }
}
