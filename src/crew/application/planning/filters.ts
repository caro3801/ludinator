import { conflictsOf } from '../../domain/model/overlap'
import { normalizeName } from '../../../shared/text/normalizeName'
import { festivalDays } from '../../../shared/edition/editionDays'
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

/** Lookups derived from one view, built once per view (each state broadcast is a new, immutable view). */
export interface PlanningIndex {
  slots: ReadonlyMap<string, { post: PostView; slot: SlotView }>
  /** Assigned volunteer ids per slot, in assignment order. */
  assignees: ReadonlyMap<string, readonly string[]>
  names: ReadonlyMap<string, string>
  /** Slots and volunteers involved in an overlap (conflictsOf runs once per view). */
  conflictSlots: ReadonlySet<string>
  conflictVolunteers: ReadonlySet<string>
}

const indexes = new WeakMap<CrewView, PlanningIndex>()

/** The index of a view, computed on first use and reused by every read-model call on that same view. */
export function planningIndex(view: CrewView): PlanningIndex {
  const cached = indexes.get(view)
  if (cached) return cached
  const slots = new Map<string, { post: PostView; slot: SlotView }>()
  for (const post of view.posts)
    for (const slot of post.slots) if (!slots.has(slot.id)) slots.set(slot.id, { post, slot })
  const assignees = new Map<string, string[]>()
  for (const a of view.schedule?.assignments ?? []) {
    const list = assignees.get(a.slotId)
    if (list) list.push(a.volunteerId)
    else assignees.set(a.slotId, [a.volunteerId])
  }
  const conflicts = conflictsOf(view)
  const index: PlanningIndex = {
    slots,
    assignees,
    names: new Map(view.volunteers.map((v) => [v.id, v.name])),
    conflictSlots: new Set(conflicts.flatMap((c) => [c.slotIdA, c.slotIdB])),
    conflictVolunteers: new Set(conflicts.map((c) => c.volunteerId)),
  }
  indexes.set(view, index)
  return index
}

export function findSlot(view: CrewView, slotId: string): { post: PostView; slot: SlotView } | null {
  return planningIndex(view).slots.get(slotId) ?? null
}

export function assigneeIds(view: CrewView, slotId: string): string[] {
  return [...(planningIndex(view).assignees.get(slotId) ?? [])]
}

export function assigneeNames(view: CrewView, slotId: string): string[] {
  const { names } = planningIndex(view)
  return assigneeIds(view, slotId).map((id) => names.get(id)).filter((n): n is string => n !== undefined)
}

export function slotStatus(view: CrewView, slotId: string): SlotStatus {
  const index = planningIndex(view)
  const min = index.slots.get(slotId)?.post.minVolunteers ?? 0
  const assigned = index.assignees.get(slotId)?.length ?? 0
  return { assigned, min, complete: assigned >= min, conflict: index.conflictSlots.has(slotId) }
}

/** Slots under their minimum, within the filtered days (todoOnly and search do not apply). */
export function todoCount(view: CrewView, filters: PlanningFilters): number {
  let count = 0
  for (const post of view.posts)
    for (const slot of post.slots)
      if (dayMatches(filters, slot.window.day) && !slotStatus(view, slot.id).complete) count++
  return count
}

/** « À compléter » alone hides the slots (no day, no search), and it hides them all: every slot has its minimum. */
export function onlyFilledSlotsHidden(view: CrewView, filters: PlanningFilters): boolean {
  return filters.todoOnly && filters.days.size === 0 && normalizeName(filters.search) === ''
    && view.posts.some(p => p.slots.length > 0) && todoCount(view, filters) === 0
}

/** The filter days that still have a chip (festival days of the view); the same set when nothing is dropped. */
export function knownDays(view: CrewView, days: ReadonlySet<string>): ReadonlySet<string> {
  if (days.size === 0) return days
  const names = new Set(festivalDays(view.editionDays, view.posts.flatMap(p => p.slots.map(s => s.window.day))).map(d => d.name))
  return [...days].every(d => names.has(d)) ? days : new Set([...days].filter(d => names.has(d)))
}
