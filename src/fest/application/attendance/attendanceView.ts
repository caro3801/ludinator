import { dayNameOf, frenchDateLabel } from '../../../shared/edition/editionDays'
import type { EntryView } from '../programme/FestView'

export interface AttendanceHour {
  hour: number
  /** « 14 h–15 h » (two-digit hours, « 23 h–00 h » for the last one). */
  label: string
  adults: number
  children: number
  total: number
}

export interface AttendanceDay {
  /** Local date of the click, AAAA-MM-JJ. */
  date: string
  /** « Samedi 4 juillet ». */
  label: string
  /** False for a date outside known festival days (always true while the festival days are unknown). */
  festival: boolean
  /** From the first to the last hour with entries, empty hours included at 0. */
  hours: AttendanceHour[]
  total: number
}

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
const pad = (n: number): string => String(n).padStart(2, '0')

const localDate = (at: Date): string => `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`

const hourLabel = (hour: number): string => `${pad(hour)} h–${pad((hour + 1) % 24)} h`

/** « Sam 4 »: short label of a day chip. */
export function shortDayLabel(date: string): string {
  return `${capitalize(dayNameOf(date).slice(0, 3))} ${Number(date.slice(8, 10))}`
}

/**
 * Projected entries grouped by the local date and hour of their click. Festival days come first (in
 * date order), then the other dates; nothing is dropped. While the festival days are unknown (none
 * given), no date is marked out of the festival and all dates are in date order.
 */
export function attendanceView(entries: readonly EntryView[], editionDays: readonly string[]): AttendanceDay[] {
  const byDate = new Map<string, Map<number, { adults: number; children: number }>>()
  for (const entry of entries) {
    const at = new Date(entry.recordedAt)
    const date = localDate(at)
    const hours = byDate.get(date) ?? new Map<number, { adults: number; children: number }>()
    byDate.set(date, hours)
    const bucket = hours.get(at.getHours()) ?? { adults: 0, children: 0 }
    bucket.adults += entry.adults
    bucket.children += entry.children
    hours.set(at.getHours(), bucket)
  }

  const festivalKnown = editionDays.length > 0
  const isFestival = (date: string): boolean => !festivalKnown || editionDays.includes(date)
  const dates = [...byDate.keys()].sort()
  const ordered = [...dates.filter(isFestival), ...dates.filter(d => !isFestival(d))]

  return ordered.map((date): AttendanceDay => {
    const buckets = byDate.get(date)!
    const present = [...buckets.keys()]
    const first = Math.min(...present)
    const last = Math.max(...present)
    const hours: AttendanceHour[] = []
    for (let hour = first; hour <= last; hour++) {
      const { adults, children } = buckets.get(hour) ?? { adults: 0, children: 0 }
      hours.push({ hour, label: hourLabel(hour), adults, children, total: adults + children })
    }
    return {
      date,
      label: capitalize(frenchDateLabel(date, { year: false })),
      festival: isFestival(date),
      hours,
      total: hours.reduce((sum, h) => sum + h.total, 0),
    }
  })
}

/** Today if it has entries, else the last festival date with entries, else the first date, else null. */
export function defaultDay(days: readonly AttendanceDay[], today: string): string | null {
  if (days.some(d => d.date === today)) return today
  const festival = days.filter(d => d.festival)
  return festival.at(-1)?.date ?? days[0]?.date ?? null
}
