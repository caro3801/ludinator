import { EntryCorrected } from '../../domain/events'
import { Entry } from '../../domain/model/Entry'
import { ValidationError } from '../../domain/errors/ValidationError'
import type { EntryId } from '../../../shared/types'

/** Replaces the counts of an entry; its click time stays. */
export class CorrectEntry {
  execute({ entries, entryId, adults, children }: { entries: readonly Entry[]; entryId: EntryId; adults: number; children: number }): EntryCorrected {
    const existing = entries.find((e) => e.id === entryId)
    if (!existing) throw new ValidationError('Entry not found')
    const entry = Entry.create({ ...existing, adults, children })
    return new EntryCorrected({ entryId, adults: entry.adults, children: entry.children })
  }
}
