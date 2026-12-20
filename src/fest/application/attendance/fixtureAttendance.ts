import type { EntryView } from '../programme/FestView'

/** Local click time on July `day`, 2026 (the tests run without a fixed TZ). */
export const onJuly = (day: number, hours: number, minutes: number): number =>
  new Date(2026, 6, day, hours, minutes).getTime()

/** Festival days of the fixture (Saturday 4 and Sunday 5 July 2026). */
export const fixtureEditionDays: readonly string[] = ['2026-07-04', '2026-07-05']

/**
 * Test-only shared fixture, deliberately out of time order.
 *
 * | id  | local click      | adults | children | note                          |
 * |-----|------------------|--------|----------|-------------------------------|
 * | a-5 | 2026-07-02 10:00 | 1      | 0        | out of the festival (rehearsal) |
 * | a-3 | 2026-07-04 16:10 | 0      | 1        |                               |
 * | a-1 | 2026-07-04 14:05 | 2      | 0        |                               |
 * | a-4 | 2026-07-05 00:30 | 1      | 0        | after midnight → Sunday       |
 * | a-2 | 2026-07-04 14:32 | 2      | 1        |                               |
 *
 * Saturday: 14 h → 4 adults 1 child, 15 h → 0 (empty hour), 16 h → 1 child; 6 people.
 */
export const fixtureAttendance: readonly EntryView[] = [
  { id: 'a-5', adults: 1, children: 0, recordedAt: onJuly(2, 10, 0) },
  { id: 'a-3', adults: 0, children: 1, recordedAt: onJuly(4, 16, 10) },
  { id: 'a-1', adults: 2, children: 0, recordedAt: onJuly(4, 14, 5) },
  { id: 'a-4', adults: 1, children: 0, recordedAt: onJuly(5, 0, 30) },
  { id: 'a-2', adults: 2, children: 1, recordedAt: onJuly(4, 14, 32) },
]
