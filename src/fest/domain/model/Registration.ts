import { ValidationError } from '../errors/ValidationError'
import { RegistrationId, FestSlotId } from '../../../shared/types'
import { MAX_PERSON_NAME_LENGTH } from '../../../shared/text/personName'

/** Same limit as the server's payload check (src/server/fest/festPayloads.ts) and a Crew volunteer's name. */
export const MAX_REGISTRATION_NAME_LENGTH = MAX_PERSON_NAME_LENGTH

/** Snapshot written into the events: never the participant's name. */
export interface RegistrationJSON {
  id: RegistrationId
  slotId: FestSlotId
  waitlisted: boolean
  promotedAt: string | null
}

function validName(name: string): string {
  const trimmed = name?.trim() ?? ''
  if (!trimmed) throw new ValidationError('Registration name cannot be empty')
  if (trimmed.length > MAX_REGISTRATION_NAME_LENGTH) throw new ValidationError(`Registration name cannot exceed ${MAX_REGISTRATION_NAME_LENGTH} characters`)
  return trimmed
}

/**
 * One place on a slot. The name is validated and held in memory only: it lives in the
 * server's erasable names registry, never in the journal, so `toJSON` leaves it out.
 */
export class Registration {
  #id: RegistrationId
  #slotId: FestSlotId
  #personName: string | null
  #waitlisted: boolean
  #promotedAt: string | null

  constructor(id: RegistrationId, slotId: FestSlotId, personName: string | null, waitlisted: boolean = false, promotedAt: string | null = null) {
    this.#id = id
    this.#slotId = slotId
    this.#personName = personName
    this.#waitlisted = waitlisted
    this.#promotedAt = promotedAt
  }

  get id(): RegistrationId { return this.#id }
  get slotId(): FestSlotId { return this.#slotId }
  /** Known only when the registration was just created or renamed, or read from a named view. */
  get personName(): string | null { return this.#personName }
  get waitlisted(): boolean { return this.#waitlisted }
  get promotedAt(): string | null { return this.#promotedAt }

  updateName(name: string): void {
    this.#personName = validName(name)
  }

  /** Leaves the waitlist: the time is kept in the journal. */
  promote(at: string): void {
    this.#waitlisted = false
    this.#promotedAt = at
  }

  toJSON(): RegistrationJSON {
    return { id: this.#id, slotId: this.#slotId, waitlisted: this.#waitlisted, promotedAt: this.#promotedAt }
  }

  /**
   * Old snapshots may carry `personName` (written before names left the journal); a projected
   * view may carry the registry's name. Either is kept in memory only.
   */
  static fromJSON(data: { id: RegistrationId, slotId: FestSlotId, waitlisted?: boolean, promotedAt?: string | null, personName?: unknown }): Registration {
    const personName = typeof data.personName === 'string' ? data.personName : null
    return new Registration(data.id, data.slotId, personName, data.waitlisted ?? false, data.promotedAt ?? null)
  }

  static create(id: RegistrationId, slotId: FestSlotId, name: string, { waitlisted = false } = {}): Registration {
    if (typeof id !== 'string' || !id.trim()) throw new ValidationError('Registration id cannot be empty')
    return new Registration(id, slotId, validName(name), waitlisted)
  }
}
