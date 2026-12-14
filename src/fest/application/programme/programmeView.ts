import { dateOfDay, festivalDays, frenchDateLabel } from '../../../shared/edition/editionDays'
import { normalizeName } from '../../../shared/text/normalizeName'
import type { ActivityView, FestView, RegistrationView, SlotView } from './FestView'

export interface ProgrammeFilters { days: ReadonlySet<string>; search: string }

export interface PersonRow { registrationId: string; name: string; state: string }

/** A registration of this device not in the projected state yet (« à envoyer »). */
export interface PendingName { registrationId: string; slotId: string; personName: string }

export interface PendingRow { registrationId: string; name: string }

export interface ProgrammeSlot {
  slotId: string
  activityId: string
  activityName: string
  location: string | null
  startTime: string
  endTime: string
  fill: string
  full: boolean
  past: boolean
  warning: string | null
  people: PersonRow[]
  /** The names not sent yet on this slot (those matching the search, when there is one). */
  pending: PendingRow[]
}

export interface DayGroup { day: string; date: string | null; label: string; slots: ProgrammeSlot[] }

const ERASED_NAME = 'Nom effacé'

const pad = (n: number): string => String(n).padStart(2, '0')

/** French ordinal of a waitlist rank: 1re, 2e, 3e… */
export function ordinal(rank: number): string {
  return rank === 1 ? '1re' : `${rank}e`
}

function personState(r: RegistrationView): string {
  if (r.waitlisted) return `en attente (${ordinal(r.rank ?? 1)})`
  if (r.promotedAt) {
    const at = new Date(r.promotedAt)
    if (!Number.isNaN(at.getTime())) return `monté·e de la liste d'attente à ${pad(at.getHours())}:${pad(at.getMinutes())}`
  }
  return 'inscrit·e'
}

function fillText(slot: SlotView): string {
  const { registeredCount: registered, waitlistCount: waiting, max } = slot
  if (max !== null && registered >= max) return waiting > 0 ? `Complet · ${waiting} en attente` : 'Complet'
  if (max !== null) return `${registered} / ${max}`
  return `${registered} inscrit·${registered < 2 ? 'e' : 'es'}`
}

/** End of the slot in local time; null when the day has no known date. */
function endOf(date: string | null, endTime: string): Date | null {
  const day = date && /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  const time = /^(\d{2}):(\d{2})$/.exec(endTime)
  if (!day || !time) return null
  return new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]), Number(time[1]), Number(time[2]))
}

function toProgrammeSlot(activity: ActivityView, slot: SlotView, date: string | null, people: RegistrationView[], pending: PendingName[], now: Date): ProgrammeSlot {
  const end = endOf(date, slot.endTime)
  return {
    slotId: slot.id,
    activityId: activity.id,
    activityName: activity.name,
    location: activity.location,
    startTime: slot.startTime,
    endTime: slot.endTime,
    fill: fillText(slot),
    full: slot.max !== null && slot.registeredCount >= slot.max,
    past: end !== null && end.getTime() <= now.getTime(),
    warning: slot.min !== null && slot.registeredCount < slot.min ? `il manque ${slot.min - slot.registeredCount}` : null,
    people: people.map(r => ({ registrationId: r.id, name: r.personName ?? ERASED_NAME, state: personState(r) })),
    pending: pending.map(p => ({ registrationId: p.registrationId, name: p.personName })),
  }
}

/**
 * The programme grouped by festival day, slots by start time, filtered by day and search. The search
 * matches an activity name, a projected person or a name not sent yet (`pending`).
 */
export function programmeView(view: FestView, editionDays: readonly string[], filters: ProgrammeFilters, now: Date,
  pending: readonly PendingName[] = []): DayGroup[] {
  const slotDays = view.activities.flatMap(a => a.slots.map(s => s.day))
  const known = festivalDays(editionDays, slotDays)
  const extra = [...new Set(slotDays)].filter(d => !known.some(k => k.name === d)).map(name => ({ name, date: null }))
  const days = [...known, ...extra]
  const query = normalizeName(filters.search)
  const matches = (name: string): boolean => normalizeName(name).includes(query)

  const groups: DayGroup[] = []
  for (const { name, date } of days) {
    if (filters.days.size > 0 && !filters.days.has(name)) continue
    const slots: { slot: ProgrammeSlot }[] = []
    for (const activity of view.activities) {
      const activityMatches = query === '' || matches(activity.name)
      for (const slot of activity.slots) {
        if (slot.day !== name) continue
        const onSlot = pending.filter(p => p.slotId === slot.id)
        const people = activityMatches ? slot.registrations : slot.registrations.filter(r => r.personName !== null && matches(r.personName))
        const waiting = activityMatches ? onSlot : onSlot.filter(p => matches(p.personName))
        if (!activityMatches && people.length === 0 && waiting.length === 0) continue
        slots.push({ slot: toProgrammeSlot(activity, slot, date ?? dateOfDay(days, name), people, waiting, now) })
      }
    }
    if (slots.length === 0 && query !== '') continue
    slots.sort((a, b) => a.slot.startTime.localeCompare(b.slot.startTime))
    groups.push({ day: name, date, label: date ? frenchDateLabel(date, { year: false }) : name, slots: slots.map(s => s.slot) })
  }
  return groups
}
