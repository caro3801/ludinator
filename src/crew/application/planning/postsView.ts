import { compareSlotsByDay } from '../../../shared/edition/dayOrder'
import type { CrewView } from './CrewView'
import { assigneeNames, dayMatches, slotStatus, textMatches, type PlanningFilters, type SlotStatus } from './filters'

export interface SlotRow {
  slotId: string
  day: string
  startTime: string
  endTime: string
  names: string[]
  status: SlotStatus
}
export interface PostRows {
  post: { id: string; name: string; min: number; location: string }
  slots: SlotRow[]
  /** Slots under their minimum within the filtered days (as `todoCount`: todoOnly and search do not apply). */
  todo: number
  /** People missing on those same slots. */
  missing: number
  /** The post has at least one slot, whatever the filters. */
  hasSlots: boolean
}

/** Header summary of a post: its minimum, then what is left to fill (nothing for a post without any slot). */
export function postSummary({ post, todo, hasSlots }: PostRows): string {
  const min = `min ${post.min}`
  if (!hasSlots) return min
  return `${min} · ${todo === 0 ? 'complet' : `${todo} à compléter`}`
}

/**
 * Posts by name, slots by day then time. Filters: days, todoOnly (incomplete slots only; a post
 * without any slot stays listed), search (post name keeps all its slots, else only slots with a
 * matching assignee). A post that has slots but none left after filtering is dropped.
 */
export function postsView(view: CrewView, filters: PlanningFilters): PostRows[] {
  const filtering = filters.todoOnly || filters.days.size > 0
  const rows: PostRows[] = []
  for (const post of view.posts) {
    const nameMatch = textMatches(filters.search, post.name)
    const slots: SlotRow[] = []
    let todo = 0
    let missing = 0
    for (const slot of [...post.slots].sort(compareSlotsByDay)) {
      if (!dayMatches(filters, slot.window.day)) continue
      const status = slotStatus(view, slot.id)
      if (!status.complete) {
        todo++
        missing += status.min - status.assigned
      }
      if (filters.todoOnly && status.complete) continue
      const names = assigneeNames(view, slot.id)
      if (!nameMatch && !names.some((n) => textMatches(filters.search, n))) continue
      slots.push({ slotId: slot.id, day: slot.window.day, startTime: slot.window.startTime, endTime: slot.window.endTime, names, status })
    }
    if (slots.length === 0) {
      if (post.slots.length > 0 && (filtering || !nameMatch)) continue
      if (!nameMatch) continue
    }
    rows.push({
      post: { id: post.id, name: post.name, min: post.minVolunteers, location: post.location },
      slots, todo, missing, hasSlots: post.slots.length > 0,
    })
  }
  return rows.sort((a, b) => a.post.name.localeCompare(b.post.name, 'fr'))
}
