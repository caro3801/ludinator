import { conflictsOf } from '../../domain/model/overlap'
import { normalizeName } from '../../domain/accounts/normalizeName'
import type { CrewView, PostView, SlotView } from './CrewView'

export interface PlanningFilters {
  /** Empty = every day. */
  days: ReadonlySet<string>
  todoOnly: boolean
  search: string
}

export interface SlotStatus { assigned: number; min: number; complete: boolean; conflict: boolean }

export function dayMatches(filters: PlanningFilters, day: string): boolean {
  return filters.days.size === 0 || filters.days.has(day)
}

/** Normalized substring match; an empty query matches everything. */
export function textMatches(query: string, text: string): boolean {
  const q = normalizeName(query)
  return q === '' || normalizeName(text).includes(q)
}

export function findSlot(view: CrewView, slotId: string): { post: PostView; slot: SlotView } | null {
  for (const post of view.posts) {
    const slot = post.slots.find((s) => s.id === slotId)
    if (slot) return { post, slot }
  }
  return null
}

export function assigneeIds(view: CrewView, slotId: string): string[] {
  return (view.schedule?.assignments ?? []).filter((a) => a.slotId === slotId).map((a) => a.volunteerId)
}

export function assigneeNames(view: CrewView, slotId: string): string[] {
  const names = new Map(view.volunteers.map((v) => [v.id, v.name]))
  return assigneeIds(view, slotId).map((id) => names.get(id)).filter((n): n is string => n !== undefined)
}

export function slotStatus(view: CrewView, slotId: string): SlotStatus {
  const found = findSlot(view, slotId)
  const min = found?.post.minVolunteers ?? 0
  const assigned = assigneeIds(view, slotId).length
  const conflict = conflictsOf(view).some((c) => c.slotIdA === slotId || c.slotIdB === slotId)
  return { assigned, min, complete: assigned >= min, conflict }
}

/** Slots under their minimum, within the filtered days (todoOnly and search do not apply). */
export function todoCount(view: CrewView, filters: PlanningFilters): number {
  let count = 0
  for (const post of view.posts)
    for (const slot of post.slots)
      if (dayMatches(filters, slot.window.day) && !slotStatus(view, slot.id).complete) count++
  return count
}
