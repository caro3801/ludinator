import { EntryRecorded } from '../../domain/events'
import { Entry } from '../../domain/model/Entry'
import { ValidationError } from '../../domain/errors/ValidationError'
import type { EntryId } from '../../../shared/types'

/** A phone clock this far ahead of the server is wrong: the entry counts at the server time. */
export const MAX_CLOCK_AHEAD_MS = 5 * 60_000
/** A phone clock this far behind the server is wrong too (e.g. reset to 1970): the entry counts at the server time. */
export const MAX_CLOCK_BEHIND_MS = 12 * 60 * 60_000

interface RecordEntryInput {
  entries: readonly Entry[]
  entryId: EntryId
  adults: number
  children: number
  /** Time of the click on the phone, ms since the epoch. */
  recordedAt: number
  /** Server time, ms since the epoch. */
  now: number
  /** Time of the last Fest reset (ms), null if none: an earlier click belongs to the previous festival. */
  lastResetAt: number | null
}

/** Records one group let in, at the time of the click, bounded by the server clock. */
export class RecordEntry {
  execute({ entries, entryId, adults, children, recordedAt, now, lastResetAt }: RecordEntryInput): EntryRecorded {
    if (entries.some((e) => e.id === entryId)) throw new ValidationError('Entry already exists')
    // The reset check runs on the phone's own time first: a rehearsal entry left in a queue stays refused, however old.
    if (lastResetAt !== null && recordedAt < lastResetAt) throw new ValidationError('Entry recorded before the last reset')
    const clockIsWrong = recordedAt > now + MAX_CLOCK_AHEAD_MS || recordedAt < now - MAX_CLOCK_BEHIND_MS
    const at = clockIsWrong ? now : recordedAt
    const entry = Entry.create({ id: entryId, adults, children, recordedAt: at })
    return new EntryRecorded({ entryId: entry.id, adults: entry.adults, children: entry.children, recordedAt: entry.recordedAt, occurredAt: new Date(now).toISOString() })
  }
}
