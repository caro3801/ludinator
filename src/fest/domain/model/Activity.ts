import { ActivityName } from './ActivityName'
import { TimeSlot } from './TimeSlot'
import { ValidationError } from '../errors/ValidationError'
import { generateId } from '../../../shared/generateId'
import { ActivityId, SlotId } from "../../../shared/types";
import {TimeWindow} from "./TimeWindow";

export const MAX_LOCATION_LENGTH = 120

/** Trimmed, at most 120 characters, empty means no location. */
function normalizeLocation(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw !== 'string') throw new ValidationError('Location must be text')
  const trimmed = raw.trim()
  if (trimmed.length > MAX_LOCATION_LENGTH) throw new ValidationError(`Location cannot exceed ${MAX_LOCATION_LENGTH} characters`)
  return trimmed === '' ? null : trimmed
}

export class Activity {
  #id: ActivityId
  #name: ActivityName
  #location: string | null
  #slots: TimeSlot[]

  constructor(id: ActivityId, name: ActivityName, location: string | null = null) {
    this.#id = id
    this.#name = name
    this.#location = location
    this.#slots = []
  }

  get id(): ActivityId { return this.#id }
  get name(): ActivityName { return this.#name }
  get location(): string | null { return this.#location }
  get slots(): TimeSlot[] { return [...this.#slots] }

  updateName(raw: string): void { this.#name = new ActivityName(raw) }

  updateLocation(raw: string | null): void { this.#location = normalizeLocation(raw) }

  updateSlot(slotId: SlotId, window: TimeWindow, limits: { min: number | null, max: number | null }, now: string): void {
    this.findSlot(slotId).reconfigure(window, limits, now)
  }

  addSlot(window: TimeWindow, { min = null, max = null }: { min?: number | null, max?: number | null } = {}): TimeSlot {
    const slot = TimeSlot.create(this.#id, window, { min, max })
    this.#slots.push(slot)
    return slot
  }

  removeSlot(slotId: SlotId): void {
    this.#slots = this.#slots.filter(s => s.id !== slotId)
  }

  findSlot(slotId: SlotId): TimeSlot {
    const slot = this.#slots.find(s => s.id === slotId)
    if (!slot) throw new ValidationError(`Slot not found: ${slotId}`)
    return slot
  }

  /** Registration ids are unique: a known id cannot be registered again anywhere in the activity. */
  hasRegistration(registrationId: string): boolean {
    return this.#slots.some(s => s.hasRegistration(registrationId))
  }

  toJSON(): { id: ActivityId, name: string, location: string | null, slots: unknown[] } {
    return {
      id: this.#id,
      name: this.#name.value,
      location: this.#location,
      slots: this.#slots.map(s => s.toJSON()),
    }
  }

  static fromJSON(data: { id: ActivityId, name: string, location: string | null, slots: unknown[] }): Activity {
    const activity = new Activity(data.id, new ActivityName(data.name), data.location)
    activity.#slots = data.slots.map(s => TimeSlot.fromJSON(s as any))
    return activity
  }

  static create(rawName: string, location: string | null = null): Activity {
    return new Activity(generateId() as ActivityId, new ActivityName(rawName), normalizeLocation(location))
  }
}
