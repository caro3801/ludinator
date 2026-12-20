import { EntryDeleted } from '../../domain/events'
import type { Entry } from '../../domain/model/Entry'
import { ValidationError } from '../../domain/errors/ValidationError'
import type { EntryId } from '../../../shared/types'

/** Removes an entry from the count. */
export class DeleteEntry {
  execute({ entries, entryId }: { entries: readonly Entry[]; entryId: EntryId }): EntryDeleted {
    if (!entries.some((e) => e.id === entryId)) throw new ValidationError('Entry not found')
    return new EntryDeleted({ entryId })
  }
}
