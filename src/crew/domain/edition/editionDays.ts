import { compareDays } from '../utils/dayOrder'

export interface FestivalDay {
  name: string
  date: string | null
}

const DAY_NAMES = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'] as const
const MONTH_NAMES = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
] as const

function parseIso(isoDate: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  return real ? date : null
}

/** True for a real calendar date written AAAA-MM-JJ. */
export function isIsoDate(value: string): boolean {
  return parseIso(value) !== null
}

function mustParse(isoDate: string): Date {
  const date = parseIso(isoDate)
  if (!date) throw new Error(`Invalid ISO date: ${isoDate}`)
  return date
}

/** French lowercase weekday of an ISO date, computed in UTC (independent of the time zone). */
export function dayNameOf(isoDate: string): string {
  return DAY_NAMES[mustParse(isoDate).getUTCDay()]
}

/** « samedi 4 juillet 2026 » (or without the year), explicit tables: no dependence on the runtime ICU. */
export function frenchDateLabel(isoDate: string, options: { year: boolean }): string {
  const date = mustParse(isoDate)
  const label = `${DAY_NAMES[date.getUTCDay()]} ${date.getUTCDate()} ${MONTH_NAMES[date.getUTCMonth()]}`
  return options.year ? `${label} ${date.getUTCFullYear()}` : label
}

/** Edition dates when configured, else the distinct slot day names (without dates). */
export function festivalDays(editionDates: readonly string[], slotDays: readonly string[]): FestivalDay[] {
  if (editionDates.length > 0) {
    return [...editionDates].sort().map((date) => ({ name: dayNameOf(date), date }))
  }
  return [...new Set(slotDays)].sort(compareDays).map((name) => ({ name, date: null }))
}

export function dateOfDay(days: readonly FestivalDay[], dayName: string): string | null {
  return days.find((d) => d.name === dayName)?.date ?? null
}
