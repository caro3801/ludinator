import { ValidationError } from '../errors/ValidationError'
import { TimeWindow } from './TimeWindow'
import { Registration, type RegistrationJSON } from './Registration'
import { generateId } from '../../../shared/generateId'
import { FestSlotId, ActivityId, RegistrationId } from '../../../shared/types'

/** Capacity bounds: whole numbers >= 1 or null (unbounded); min never above max. */
export function assertLimits(min: number | null, max: number | null): void {
  for (const value of [min, max]) {
    if (value !== null && (typeof value !== 'number' || !Number.isInteger(value) || value < 1)) {
      throw new ValidationError('min and max must be whole numbers of at least 1')
    }
  }
  if (min !== null && max !== null && min > max) throw new ValidationError('min cannot exceed max')
}

export class TimeSlot {
  #id: FestSlotId
  #activityId: ActivityId
  #window: TimeWindow
  #minParticipants: number | null
  #maxParticipants: number | null
  #registrations: Registration[]

  constructor(id: FestSlotId, activityId: ActivityId, window: TimeWindow, { min = null, max = null }: { min?: number | null, max?: number | null } = {}) {
    this.#id = id
    this.#activityId = activityId
    this.#window = window
    this.#minParticipants = min
    this.#maxParticipants = max
    this.#registrations = []
  }

  get id(): FestSlotId { return this.#id }
  get activityId(): ActivityId { return this.#activityId }
  get window(): TimeWindow { return this.#window }
  get minParticipants(): number | null { return this.#minParticipants }
  get maxParticipants(): number | null { return this.#maxParticipants }
  get registrations(): Registration[] { return [...this.#registrations] }
  get registrationCount(): number { return this.#registrations.length }
  /** Registrations holding a place (the waitlist excluded). */
  get registeredCount(): number { return this.#registrations.filter(r => !r.waitlisted).length }
  get isOverCapacity(): boolean { return this.#registrations.some(r => r.waitlisted) }
  get isUnderstaffed(): boolean { return this.#minParticipants !== null && this.registeredCount < this.#minParticipants }

  hasRegistration(id: RegistrationId): boolean { return this.#registrations.some(r => r.id === id) }

  /** Registered while there is room (or no max), otherwise at the end of the waitlist. */
  addRegistration(id: RegistrationId, name: string): Registration {
    if (this.hasRegistration(id)) throw new ValidationError('Registration already exists')
    const reg = Registration.create(id, this.#id, name, { waitlisted: !this.#hasRoom() })
    this.#registrations.push(reg)
    return reg
  }

  updateRegistration(id: RegistrationId, name: string): void {
    const reg = this.#registrations.find(r => r.id === id)
    if (!reg) throw new ValidationError(`Registration not found: ${id}`)
    reg.updateName(name)
  }

  /** A registered person leaving frees a place: the waitlist moves up, at `now`. Unknown id: refused. */
  removeRegistration(id: RegistrationId, now: string): void {
    const removed = this.#registrations.find(r => r.id === id)
    if (!removed) throw new ValidationError(`Registration not found: ${id}`)
    this.#registrations = this.#registrations.filter(r => r.id !== id)
    if (!removed.waitlisted) this.#promote(now)
  }

  /**
   * Changes the window and the bounds. A max below the registered count is refused;
   * a raised or removed max promotes the waitlist (at `now`).
   */
  reconfigure(window: TimeWindow, { min, max }: { min: number | null, max: number | null }, now: string): void {
    assertLimits(min, max)
    if (max !== null && max < this.registeredCount) throw new ValidationError('max below registered count')
    this.#window = window
    this.#minParticipants = min
    this.#maxParticipants = max
    this.#promote(now)
  }

  #hasRoom(): boolean {
    return this.#maxParticipants === null || this.registeredCount < this.#maxParticipants
  }

  /** Promotes the waitlist in arrival order while there is room. Nobody is ever demoted. */
  #promote(now: string): void {
    let next = this.#registrations.find(r => r.waitlisted)
    while (next && this.#hasRoom()) {
      next.promote(now)
      next = this.#registrations.find(r => r.waitlisted)
    }
  }

  toJSON(): {
    id: FestSlotId,
    activityId: ActivityId,
    window: { day: string, startTime: string, endTime: string },
    minParticipants: number | null,
    maxParticipants: number | null,
    registrations: RegistrationJSON[]
  } {
    return {
      id: this.#id,
      activityId: this.#activityId,
      window: this.#window.toJSON(),
      minParticipants: this.#minParticipants,
      maxParticipants: this.#maxParticipants,
      registrations: this.#registrations.map(r => r.toJSON()),
    }
  }

  static fromJSON(data: {
    id: FestSlotId,
    activityId: ActivityId,
    window: { day: string, startTime: string, endTime: string },
    minParticipants: number | null,
    maxParticipants: number | null,
    registrations: unknown[]
  }): TimeSlot {
    const slot = new TimeSlot(
      data.id,
      data.activityId,
      TimeWindow.fromJSON(data.window),
      {
        min: data.minParticipants,
        max: data.maxParticipants,
      }
    )
    // Projected registrations carry no slotId: it is always the slot's own id.
    slot.#registrations = (data.registrations ?? []).map(r => Registration.fromJSON({ ...(r as RegistrationJSON), slotId: data.id }))
    return slot
  }

  static create(activityId: ActivityId, window: TimeWindow, opts: { min?: number | null, max?: number | null } = {}): TimeSlot {
    assertLimits(opts.min ?? null, opts.max ?? null)
    return new TimeSlot(generateId() as FestSlotId, activityId, window, opts)
  }
}
