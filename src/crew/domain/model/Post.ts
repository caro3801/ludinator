import { PostName } from './PostName'
import { TimeSlot } from './TimeSlot'
import { TimeWindow } from './TimeWindow'
import { ValidationError } from '../errors/ValidationError'
import { generateId } from '../../../shared/generateId'
import { PostId, SlotId } from '../../../shared/types'
import { compareSlotsByDay } from '../../../shared/edition/dayOrder'

const MAX_LOCATION_LENGTH = 120

export class Post {
  #id: PostId
  #name: PostName
  #minVolunteers: number
  #location = ''
  #slots: TimeSlot[]

  constructor(id: PostId, name: PostName, minVolunteers: number) {
    this.#id = id
    this.#name = name
    this.#minVolunteers = minVolunteers
    this.#slots = []
  }

  get id() { return this.#id }
  get name(): PostName { return this.#name }
  get minVolunteers(): number { return this.#minVolunteers }
  get location(): string { return this.#location }
  get slots(): TimeSlot[] {
    return [...this.#slots].sort(compareSlotsByDay)
  }

  updateName(rawName: string): void {
    this.#name = new PostName(rawName)
  }

  updateLocation(rawLocation: string): void {
    const location = rawLocation.trim()
    if (location.length > MAX_LOCATION_LENGTH) {
      throw new ValidationError(`location must be at most ${MAX_LOCATION_LENGTH} characters`)
    }
    this.#location = location
  }

  updateMinVolunteers(minVolunteers: number): void {
    Post.#assertMinVolunteers(minVolunteers)
    this.#minVolunteers = minVolunteers
  }

  static #assertMinVolunteers(minVolunteers: number): void {
    if (!Number.isInteger(minVolunteers) || minVolunteers < 1) {
      throw new ValidationError('minVolunteers must be a positive integer')
    }
  }

  addSlot(window: TimeWindow): TimeSlot {
    const slot = TimeSlot.create(this.#id, window)
    this.#slots.push(slot)
    return slot
  }

  removeSlot(slotId: string): void {
    this.#slots = this.#slots.filter(s => s.id !== slotId)
  }

  updateSlotWindow(slotId: string, newWindow: TimeWindow): TimeSlot {
    const slot = this.#slots.find(s => s.id === slotId)
    if (!slot) throw new ValidationError(`Slot not found: ${slotId}`)
    slot.updateWindow(newWindow)
    return slot
  }

  toJSON(): { id: PostId, name: string, minVolunteers: number, location: string, slots: { id: SlotId, postId: PostId, window: { day: string, startTime: string, endTime: string } }[] } {
    return {
      id: this.#id,
      name: this.#name.value,
      minVolunteers: this.#minVolunteers,
      location: this.#location,
      slots: this.slots.map(s => s.toJSON()),
    }
  }

  static fromJSON(data: { id: PostId, name: string, minVolunteers: number, location?: string, slots: { id: string, postId: string, window: { day: string, startTime: string, endTime: string } }[] }): Post {
    const post = new Post(data.id, new PostName(data.name), data.minVolunteers)
    post.#location = data.location ?? ''
    post.#slots = data.slots.map(s => TimeSlot.fromJSON(s))
    return post
  }

  static create(rawName: string, minVolunteers: number): Post {
    const name = new PostName(rawName)
    Post.#assertMinVolunteers(minVolunteers)
    return new Post(generateId(), name, minVolunteers)
  }
}
