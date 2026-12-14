import { findOverlap, windowsOfPosts } from '../../domain/model/overlap'
import { covers, presenceOn } from '../../domain/model/Presence'
import { festivalDays } from '../../../shared/edition/editionDays'
import type { CrewView } from '../planning/CrewView'

export interface OpenSlot {
  slotId: string
  postName: string
  location: string
  day: string
  startTime: string
  endTime: string
  missing: number
}

function candidates(view: CrewView, volunteerId: string, ignoreSlotId?: string): OpenSlot[] {
  const windows = windowsOfPosts(view.posts)
  const assignments = view.schedule?.assignments ?? []
  const counts = new Map<string, number>()
  for (const a of assignments) counts.set(a.slotId, (counts.get(a.slotId) ?? 0) + 1)
  const mine = new Set(assignments.filter((a) => a.volunteerId === volunteerId).map((a) => a.slotId))
  const open: OpenSlot[] = []
  for (const post of view.posts) {
    for (const slot of post.slots) {
      const missing = post.minVolunteers - (counts.get(slot.id) ?? 0)
      if (missing <= 0 || mine.has(slot.id)) continue
      if (findOverlap(volunteerId, windows.get(slot.id)!, assignments, windows, ignoreSlotId) !== null) continue
      const { day, startTime, endTime } = slot.window
      open.push({ slotId: slot.id, postName: post.name, location: post.location, day, startTime, endTime, missing })
    }
  }
  const dayRank = new Map(festivalDays(view.editionDays, view.posts.flatMap((p) => p.slots.map((s) => s.window.day))).map((d, i) => [d.name, i]))
  const rank = (day: string) => dayRank.get(day) ?? Number.MAX_SAFE_INTEGER
  return open.sort((a, b) => rank(a.day) - rank(b.day) || a.startTime.localeCompare(b.startTime))
}

/** Slots under their minimum that the volunteer is not on and can take without overlap. Presence does not filter. */
export function openSlots(view: CrewView, volunteerId: string): OpenSlot[] {
  return candidates(view, volunteerId)
}

/** Slots the volunteer could move to from `fromSlotId`: overlap ignores the origin, presence must cover; same day first. */
export function changeCandidates(view: CrewView, volunteerId: string, fromSlotId: string): OpenSlot[] {
  const fromDay = view.posts.flatMap((p) => p.slots).find((s) => s.id === fromSlotId)?.window.day
  const all = candidates(view, volunteerId, fromSlotId).filter((o) =>
    covers(presenceOn(view.presences[volunteerId], o.day), o),
  )
  return [...all.filter((o) => o.day === fromDay), ...all.filter((o) => o.day !== fromDay)]
}
