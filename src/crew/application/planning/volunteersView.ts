import { windowsOfPosts } from '../../domain/model/overlap'
import { festivalDays } from '../../../shared/edition/editionDays'
import { presenceOn, type Presence } from '../../domain/model/Presence'
import type { CrewView } from './CrewView'
import { planningIndex, textMatches, type PlanningFilters } from './filters'
import { shortDayLabel } from './format'
import type { VolunteerSort } from './sorting'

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

const byName = (a: VolunteerRow, b: VolunteerRow): number => a.name.localeCompare(b.name, 'fr')
/** To the minute, like the hours shown: a sum of fractions of hours is not exact. */
const minutes = (row: VolunteerRow): number => Math.round(row.hours * 60)

const COMPARE: Record<VolunteerSort, (a: VolunteerRow, b: VolunteerRow) => number> = {
  name: byName,
  'hours-asc': (a, b) => minutes(a) - minutes(b) || byName(a, b),
  'hours-desc': (a, b) => minutes(b) - minutes(a) || byName(a, b),
  conflicts: (a, b) => Number(b.conflict) - Number(a.conflict) || byName(a, b),
}

/** The volunteers the search keeps; the only filter of this list. */
export function matchingVolunteers(view: CrewView, filters: PlanningFilters): CrewView['volunteers'] {
  return view.volunteers.filter((v) => textMatches(filters.search, v.name))
}

/** Volunteers in the `sort` order (by name unless told otherwise); only `search` applies (on the name). */
export function volunteersView(view: CrewView, filters: PlanningFilters, sort: VolunteerSort = 'name'): VolunteerRow[] {
  const hours = hoursByVolunteer(view)
  const conflicting = planningIndex(view).conflictVolunteers
  return matchingVolunteers(view, filters)
    .map((v) => ({
      id: v.id,
      name: v.name,
      hours: hours.get(v.id) ?? 0,
      presenceSummary: presenceSummary(view, v.id),
      conflict: conflicting.has(v.id),
    }))
    .sort(COMPARE[sort])
}
