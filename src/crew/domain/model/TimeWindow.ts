import { ValidationError } from '../errors/ValidationError'

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/

function isHHMM(value: unknown): value is string {
  return typeof value === 'string' && HH_MM.test(value)
}

export class TimeWindow {
  #day: string
  #startTime: string
  #endTime: string

  /** Set only while fromJSON runs: replayed windows are trusted as stored (R33). */
  static #replaying = false

  /** Validates new input: day required (trimmed, lowercased), HH:MM times, start before end. */
  constructor(day: string, startTime: string, endTime: string) {
    const normalizedDay = typeof day === 'string' ? day.trim().toLowerCase() : ''
    if (!TimeWindow.#replaying) {
      if (normalizedDay === '') throw new ValidationError('day is required')
      if (!isHHMM(startTime)) throw new ValidationError('startTime must be HH:MM')
      if (!isHHMM(endTime)) throw new ValidationError('endTime must be HH:MM')
      if (startTime >= endTime) throw new ValidationError('startTime must be before endTime')
    }
    this.#day = normalizedDay
    this.#startTime = startTime
    this.#endTime = endTime
  }

  get day(): string { return this.#day }
  get startTime(): string { return this.#startTime }
  get endTime(): string { return this.#endTime }

  get durationHours(): number {
    const toMinutes = (t: string): number => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
    return (toMinutes(this.#endTime) - toMinutes(this.#startTime)) / 60
  }

  overlaps(other: TimeWindow): boolean {
    return this.#day === other.day
      && this.#startTime < other.endTime
      && this.#endTime > other.startTime
  }

  toJSON(): { day: string, startTime: string, endTime: string } {
    return { day: this.#day, startTime: this.#startTime, endTime: this.#endTime }
  }

  /** Rebuilds a stored window without validating it, so an old log always replays. */
  static fromJSON(data: { day: string, startTime: string, endTime: string }): TimeWindow {
    TimeWindow.#replaying = true
    try {
      return new TimeWindow(data.day, data.startTime, data.endTime)
    } finally {
      TimeWindow.#replaying = false
    }
  }
}
