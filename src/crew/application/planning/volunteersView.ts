import { conflictsOf, windowsOfPosts } from '../../domain/model/overlap'
import { festivalDays } from '../../domain/edition/editionDays'
import { presenceOn, type Presence } from '../../domain/model/Presence'
import type { CrewView } from './CrewView'
import { textMatches, type PlanningFilters } from './filters'
import { shortDayLabel } from './format'

export interface VolunteerRow { id: string; name: string; hours: number; presenceSummary: string; conflict: boolean }

/** Total assigned hours per volunteer, on the slots' current windows. */
export function hoursByVolunteer(view: CrewView): Map<string, number> {
  const windows = windowsOfPosts(view.posts)
  const hours = new Map<string, number>()
  for (const a of view.schedule?.assignments ?? []) {
    const w = windows.get(a.slotId)
    if (w) hours.set(a.volunteerId, (hours.get(a.volunteerId) ?? 0) + w.durationHours)
  }
  return hours
}

function clock(time: string): string {
  const [h, m] = time.split(':')
  return m === '00' ? String(Number(h)) : `${Number(h)}:${m}`
}

function rangeLabel(p: Extract<Presence, { kind: 'range' }>): string {
  return `${clock(p.from)}–${clock(p.to)}`
}

export function presenceSummary(view: CrewView, volunteerId: string): string {
  const slotDays = view.posts.flatMap((p) => p.slots.map((s) => s.window.day))
  const days = festivalDays(view.editionDays, slotDays)
  const presences = days.map((d) => ({ day: d.name, presence: presenceOn(view.presences[volunteerId], d.name) }))
  if (presences.every((x) => x.presence.kind === 'allDay')) return 'Tous les jours'
  if (presences.every((x) => x.presence.kind === 'absent')) return 'Absent·e'
  return presences
    .flatMap(({ day, presence }) => {
      if (presence.kind === 'absent') return []
      if (presence.kind === 'allDay') return [shortDayLabel(day)]
      return [`${shortDayLabel(day)} ${rangeLabel(presence)}`]
    })
    .join(', ')
}

/** Volunteers by name; only `search` applies (on the name). */
export function volunteersView(view: CrewView, filters: PlanningFilters): VolunteerRow[] {
  const hours = hoursByVolunteer(view)
  const conflicting = new Set(conflictsOf(view).map((c) => c.volunteerId))
  return view.volunteers
    .filter((v) => textMatches(filters.search, v.name))
    .map((v) => ({
      id: v.id,
      name: v.name,
      hours: hours.get(v.id) ?? 0,
      presenceSummary: presenceSummary(view, v.id),
      conflict: conflicting.has(v.id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}
