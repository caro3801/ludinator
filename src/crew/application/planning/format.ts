export { shortDay as shortDayLabel } from '../../../shared/edition/shortDay'

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** 2 -> '2 h', 6.5 -> '6 h 30', 0 -> '0 h'; minutes rounded to the minute. */
export function formatHours(hours: number): string {
  const total = Math.round(hours * 60)
  const h = Math.floor(total / 60)
  const m = total % 60
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`
}
