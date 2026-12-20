import type { EntryView } from '../programme/FestView'

/** Local click time on 2026-07-04 (the tests run without a fixed TZ). */
export const at = (hours: number, minutes: number): number => new Date(2026, 6, 4, hours, minutes).getTime()

/**
 * Test-only shared fixture, deliberately out of time order.
 *
 * | id  | time  | adults | children | label                 |
 * |-----|-------|--------|----------|-----------------------|
 * | e-3 | 13:15 | 2      | 2        | 2 adultes, 2 enfants  |
 * | e-1 | 10:05 | 1      | 0        | 1 adulte              |
 * | e-5 | 14:32 | 2      | 1        | 2 adultes, 1 enfant   |
 * | e-2 | 11:40 | 0      | 3        | 3 enfants             |
 * | e-4 | 14:20 | 3      | 0        | 3 adultes             |
 *
 * Totals: 8 adults, 6 children, 14 people.
 */
export const fixtureEntries: readonly EntryView[] = [
  { id: 'e-3', adults: 2, children: 2, recordedAt: at(13, 15) },
  { id: 'e-1', adults: 1, children: 0, recordedAt: at(10, 5) },
  { id: 'e-5', adults: 2, children: 1, recordedAt: at(14, 32) },
  { id: 'e-2', adults: 0, children: 3, recordedAt: at(11, 40) },
  { id: 'e-4', adults: 3, children: 0, recordedAt: at(14, 20) },
]
