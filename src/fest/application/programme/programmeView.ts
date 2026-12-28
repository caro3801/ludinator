import { dateOfDay, festivalDays, frenchDateLabel } from '../../../shared/edition/editionDays'
import { normalizeName } from '../../../shared/text/normalizeName'
import type { ActivityView, FestView, RegistrationView, SlotView } from './FestView'

export interface ProgrammeFilters { days: ReadonlySet<string>; search: string }

/** `toSend`: a cancellation or a correction of this device not sent yet (absent otherwise). */
export interface PersonRow { registrationId: string; name: string; state: string; toSend?: PendingChange['kind'] }

/** A cancellation or a correction of this device not in the projected state yet (« à envoyer »). */
export type PendingChange =
  | { kind: 'cancel'; registrationId: string }
  | { kind: 'update'; registrationId: string; personName: string }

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

export const ERASED_NAME = 'Nom effacé'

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

/** What a registration looks like once this device's changes not sent yet are applied. */
interface Shown { registration: RegistrationView; name: string | null; toSend?: PendingChange['kind'] }

/** Latest name per registration, then a cancellation wins (it keeps the latest name shown). */
function changeIndex(changes: readonly PendingChange[]): Map<string, { name?: string; toSend: PendingChange['kind'] }> {
  const index = new Map<string, { name?: string; toSend: PendingChange['kind'] }>()
  for (const c of changes) {
    const known = index.get(c.registrationId)
    if (c.kind === 'update') index.set(c.registrationId, { name: c.personName, toSend: known?.toSend === 'cancel' ? 'cancel' : 'update' })
    else index.set(c.registrationId, { name: known?.name, toSend: 'cancel' })
  }
  return index
}

function toProgrammeSlot(activity: ActivityView, slot: SlotView, date: string | null, people: Shown[], pending: PendingName[], now: Date): ProgrammeSlot {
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
    people: people.map(({ registration: r, name, toSend }) => ({
      registrationId: r.id, name: name ?? ERASED_NAME, state: personState(r), ...(toSend ? { toSend } : {}),
    })),
    pending: pending.map(p => ({ registrationId: p.registrationId, name: p.personName })),
  }
}

/**
 * The programme grouped by festival day, slots by start time, filtered by day and search. The search
 * matches an activity name, a projected person or a name not sent yet (`pending`). `changes` (cancellations
 * and corrections not sent yet) mark their person; a correction shows (and is searched by) its new name.
 */
export function programmeView(view: FestView, editionDays: readonly string[], filters: ProgrammeFilters, now: Date,
  pending: readonly PendingName[] = [], changes: readonly PendingChange[] = []): DayGroup[] {
  const slotDays = view.activities.flatMap(a => a.slots.map(s => s.day))
  const known = festivalDays(editionDays, slotDays)
  const extra = [...new Set(slotDays)].filter(d => !known.some(k => k.name === d)).map(name => ({ name, date: null }))
  const days = [...known, ...extra]
  const query = normalizeName(filters.search)
  const matches = (name: string): boolean => normalizeName(name).includes(query)
  const changed = changeIndex(changes)
  const shown = (r: RegistrationView): Shown => {
    const change = changed.get(r.id)
    return change ? { registration: r, name: change.name ?? r.personName, toSend: change.toSend } : { registration: r, name: r.personName }
  }

  const groups: DayGroup[] = []
  for (const { name, date } of days) {
    if (filters.days.size > 0 && !filters.days.has(name)) continue
    const slots: { slot: ProgrammeSlot }[] = []
    for (const activity of view.activities) {
      const activityMatches = query === '' || matches(activity.name)
      for (const slot of activity.slots) {
        if (slot.day !== name) continue
        const onSlot = pending.filter(p => p.slotId === slot.id)
        const all = slot.registrations.map(shown)
        const people = activityMatches ? all : all.filter(p => p.name !== null && matches(p.name))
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

/** An activity no day of the programme can show: it has no slot yet, or no longer. */
export interface SlotlessActivity { activityId: string; name: string; location: string | null }

/** The activities without slot, by name; follows the search on the name, ignores the days. */
export function slotlessActivities(view: FestView, filters: ProgrammeFilters): SlotlessActivity[] {
  const query = normalizeName(filters.search)
  return view.activities
    .filter(a => a.slots.length === 0 && normalizeName(a.name).includes(query))
    .map(a => ({ activityId: a.id, name: a.name, location: a.location }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

/** What a search found: « 2 créneaux, 1 activité sans créneau », only what there is, or the empty result. */
export function searchAnnouncement(slots: number, slotless: number): string {
  const found = [
    ...(slots > 0 ? [`${slots} ${slots < 2 ? 'créneau' : 'créneaux'}`] : []),
    ...(slotless > 0 ? [`${slotless} ${slotless < 2 ? 'activité' : 'activités'} sans créneau`] : []),
  ]
  return found.length > 0 ? found.join(', ') : 'Aucun créneau ne correspond à ta recherche.'
}
