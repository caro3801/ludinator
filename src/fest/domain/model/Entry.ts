import { ValidationError } from '../errors/ValidationError'
import type { EntryId } from '../../../shared/types'

export const MAX_ENTRY_COUNT = 99

/** One group let in at the entrance: its adults and children, and the time of the click (ms since the epoch). */
export interface Entry {
  readonly id: EntryId
  readonly adults: number
  readonly children: number
  readonly recordedAt: number
}

const validCount = (n: number): boolean => Number.isInteger(n) && n >= 0 && n <= MAX_ENTRY_COUNT

export const Entry = {
  /** Integers from 0 to 99, at least one person. */
  create({ id, adults, children, recordedAt }: Entry): Entry {
    if (!validCount(adults) || !validCount(children)) throw new ValidationError('Counts must be integers from 0 to 99')
    if (adults + children < 1) throw new ValidationError('An entry counts at least one person')
    return { id, adults, children, recordedAt }
  },
}
