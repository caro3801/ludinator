import { VolunteerId } from '../../../shared/types'

interface TimeWindow {
  day: string
  startTime: string
  endTime: string
}

export class ConflictError extends Error {
  constructor(volunteerId: VolunteerId, window: TimeWindow) {
    super(`Volunteer ${volunteerId} already has a slot overlapping ${window.day} ${window.startTime}-${window.endTime}`)
    this.name = 'ConflictError'
  }
}

const MESSAGE_PATTERN = /^Volunteer (.+?) already has a slot overlapping /

/** Recovers the volunteer id from a ConflictError message (null for any other message). */
export function conflictingVolunteerId(message: string): VolunteerId | null {
  const match = MESSAGE_PATTERN.exec(message)
  return match ? (match[1] as VolunteerId) : null
}
