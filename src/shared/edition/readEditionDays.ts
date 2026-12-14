import { isIsoDate } from './editionDays'

/** `editionDays` of a raw Crew state: ISO dates only; `[]` when absent or malformed. */
export function readEditionDays(crewState: unknown): string[] {
  if (typeof crewState !== 'object' || crewState === null) return []
  const days = (crewState as { editionDays?: unknown }).editionDays
  if (!Array.isArray(days)) return []
  return days.filter((day): day is string => typeof day === 'string' && isIsoDate(day))
}
