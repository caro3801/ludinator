import { compareDays } from '../../../shared/edition/dayOrder'
import type { CrewView } from './CrewView'
import { assigneeNames, dayMatches, slotStatus, textMatches, type PlanningFilters } from './filters'

export interface DerouleRow { slotId: string; postName: string; startTime: string; endTime: string; location: string; names: string[] }
export interface DerouleDay { day: string; rows: DerouleRow[] }

/** Running order: by day then start time. Same days / todoOnly / search rules as postsView. */
export function deroule(view: CrewView, filters: PlanningFilters): DerouleDay[] {
  const byDay = new Map<string, DerouleRow[]>()
  for (const post of view.posts) {
    const nameMatch = textMatches(filters.search, post.name)
    for (const slot of post.slots) {
      if (!dayMatches(filters, slot.window.day)) continue
      if (filters.todoOnly && slotStatus(view, slot.id).complete) continue
      const names = assigneeNames(view, slot.id)
      if (!nameMatch && !names.some((n) => textMatches(filters.search, n))) continue
      const rows = byDay.get(slot.window.day) ?? []
      rows.push({ slotId: slot.id, postName: post.name, startTime: slot.window.startTime, endTime: slot.window.endTime, location: post.location, names })
      byDay.set(slot.window.day, rows)
    }
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => compareDays(a, b))
    .map(([day, rows]) => ({
      day,
      rows: rows.sort((a, b) => a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime) || a.postName.localeCompare(b.postName, 'fr')),
    }))
}
