import { ValidationError } from '../errors/ValidationError'

/** Indication of a volunteer's availability on one day. Never blocks an assignment. */
export type Presence =
  | { kind: 'absent' }
  | { kind: 'allDay' }
  | { kind: 'range'; from: string; to: string }

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/

/** A day missing from the map (or no map at all, e.g. an old log) means present all day. */
export function presenceOn(presences: Readonly<Record<string, Presence>> | undefined, day: string): Presence {
  if (presences && Object.hasOwn(presences, day)) return presences[day]
  return { kind: 'allDay' }
}

/** True when the volunteer's presence includes the whole window. */
export function covers(presence: Presence, window: { startTime: string; endTime: string }): boolean {
  switch (presence.kind) {
    case 'allDay': return true
    case 'absent': return false
    case 'range': return presence.from <= window.startTime && window.endTime <= presence.to
  }
}

/** A range must be HH:MM times with from < to. */
export function assertValidPresence(presence: Presence): void {
  if (presence.kind !== 'range') return
  if (!HH_MM.test(presence.from) || !HH_MM.test(presence.to)) {
    throw new ValidationError('Presence range times must be HH:MM')
  }
  if (presence.from >= presence.to) {
    throw new ValidationError('Presence range: from must be before to')
  }
}

/** A fresh, validated presence holding only its own fields (new input; extra properties are dropped). */
export function normalizePresence(presence: Presence): Presence {
  switch (presence.kind) {
    case 'absent': return { kind: 'absent' }
    case 'allDay': return { kind: 'allDay' }
    case 'range': {
      const range: Presence = { kind: 'range', from: presence.from, to: presence.to }
      assertValidPresence(range)
      return range
    }
    default: throw new ValidationError('Unknown presence kind')
  }
}
