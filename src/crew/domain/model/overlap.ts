import { TimeWindow } from './TimeWindow'
import { SlotId, VolunteerId } from '../../../shared/types'

/** Current time window of each slot, keyed by slot id. */
export type SlotWindows = ReadonlyMap<SlotId, TimeWindow>

interface AssignmentRef {
  volunteerId: VolunteerId
  slotId: SlotId
}

/**
 * First slot of the volunteer that overlaps `window`, using the slots' current windows.
 * Assignments whose slot no longer exists in `windows` are ignored.
 */
export function findOverlap(
  volunteerId: VolunteerId,
  window: TimeWindow,
  assignments: readonly AssignmentRef[],
  windows: SlotWindows,
  ignoreSlotId?: SlotId,
): SlotId | null {
  for (const a of assignments) {
    if (a.volunteerId !== volunteerId || a.slotId === ignoreSlotId) continue
    const other = windows.get(a.slotId)
    if (other && other.overlaps(window)) return a.slotId
  }
  return null
}

interface PostJSON { slots: { id: SlotId, window: { day: string, startTime: string, endTime: string } }[] }
interface ScheduleJSON { assignments: AssignmentRef[] }

/** Current windows of every slot of the given posts. */
export function windowsOfPosts(posts: readonly PostJSON[]): SlotWindows {
  const windows = new Map<SlotId, TimeWindow>()
  for (const post of posts)
    for (const slot of post.slots) windows.set(slot.id, TimeWindow.fromJSON(slot.window))
  return windows
}

/** Overlapping assignment pairs of a projected state, computed with the current slot windows. */
export function conflictsOf(state: { posts: readonly PostJSON[], schedule: ScheduleJSON | null }): { volunteerId: VolunteerId, slotIdA: SlotId, slotIdB: SlotId }[] {
  const conflicts: { volunteerId: VolunteerId, slotIdA: SlotId, slotIdB: SlotId }[] = []
  if (!state.schedule) return conflicts
  const windows = windowsOfPosts(state.posts)
  const { assignments } = state.schedule
  for (let i = 0; i < assignments.length; i++) {
    for (let j = i + 1; j < assignments.length; j++) {
      const a = assignments[i], b = assignments[j]
      if (a.volunteerId !== b.volunteerId) continue
      const wa = windows.get(a.slotId), wb = windows.get(b.slotId)
      if (wa && wb && wa.overlaps(wb)) conflicts.push({ volunteerId: a.volunteerId, slotIdA: a.slotId, slotIdB: b.slotId })
    }
  }
  return conflicts
}
