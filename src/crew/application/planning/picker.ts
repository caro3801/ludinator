import { findOverlap, windowsOfPosts } from '../../domain/model/overlap'
import { covers, presenceOn } from '../../domain/model/Presence'
import type { CrewView } from './CrewView'
import { assigneeIds, findSlot } from './filters'
import { hoursByVolunteer } from './volunteersView'

export interface PickerGroups {
  available: { id: string; name: string; hours: number }[]
  unavailable: { id: string; name: string; hours: number; reason: string }[]
  busy: { id: string; name: string; reason: string }[]
}

/** Who can be assigned to a slot: busy (overlap) > unavailable (presence) > available. */
export function pickerGroups(view: CrewView, slotId: string): PickerGroups {
  const groups: PickerGroups = { available: [], unavailable: [], busy: [] }
  const found = findSlot(view, slotId)
  if (!found) return groups
  const { slot } = found
  const windows = windowsOfPosts(view.posts)
  const window = windows.get(slotId)!
  const assignments = view.schedule?.assignments ?? []
  const already = new Set(assigneeIds(view, slotId))
  const hours = hoursByVolunteer(view)
  for (const v of view.volunteers) {
    if (already.has(v.id)) continue
    const h = hours.get(v.id) ?? 0
    const overlapId = findOverlap(v.id, window, assignments, windows, slotId)
    if (overlapId) {
      const other = findSlot(view, overlapId)!
      groups.busy.push({ id: v.id, name: v.name, reason: `occupé·e : ${other.post.name} ${other.slot.window.startTime}–${other.slot.window.endTime}` })
      continue
    }
    const presence = presenceOn(view.presences[v.id], slot.window.day)
    if (!covers(presence, slot.window)) {
      const reason = presence.kind === 'range' ? `${presence.from}–${presence.to} seulement` : 'absent·e ce jour'
      groups.unavailable.push({ id: v.id, name: v.name, hours: h, reason })
      continue
    }
    groups.available.push({ id: v.id, name: v.name, hours: h })
  }
  const byHoursThenName = (a: { hours: number; name: string }, b: { hours: number; name: string }): number =>
    a.hours - b.hours || a.name.localeCompare(b.name, 'fr')
  groups.available.sort(byHoursThenName)
  groups.unavailable.sort(byHoursThenName)
  groups.busy.sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  return groups
}
