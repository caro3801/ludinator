import { dateOfDay, festivalDays } from '../../../shared/edition/editionDays'
import { linkedVolunteerId } from '../../domain/accounts/suggestVolunteer'
import type { CrewView } from '../planning/CrewView'
import { relativeLabel } from './relativeLabel'

export interface MySlotRow {
  slotId: string
  postId: string
  postName: string
  location: string
  day: string
  startTime: string
  endTime: string
  colleagues: string[]
  past: boolean
}

export interface MySlots {
  next: { row: MySlotRow; label: string | null } | null
  days: { day: string; date: string | null; rows: MySlotRow[] }[]
}

export function myVolunteerId(view: CrewView, accountId: string): string | null {
  return linkedVolunteerId(view.accountLinks, accountId)
}

/** Local date-time of a day (ISO date) at HH:MM. */
function localDate(isoDate: string, time: string): Date {
  const [y, mo, d] = isoDate.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  return new Date(y, mo - 1, d, h, mi)
}

/** The volunteer's slots on the slots' current windows, by festival day, plus the one to show first. */
export function mySlots(view: CrewView, volunteerId: string, now: Date): MySlots {
  const assignments = view.schedule?.assignments ?? []
  const mine = new Set(assignments.filter((a) => a.volunteerId === volunteerId).map((a) => a.slotId))
  const names = new Map(view.volunteers.map((v) => [v.id, v.name]))
  const slotDays = view.posts.flatMap((p) => p.slots.map((s) => s.window.day))
  const days = festivalDays(view.editionDays, slotDays)

  const entries: { row: MySlotRow; start: Date | null; end: Date | null }[] = []
  for (const post of view.posts) {
    for (const slot of post.slots) {
      if (!mine.has(slot.id)) continue
      const { day, startTime, endTime } = slot.window
      const date = dateOfDay(days, day)
      const start = date ? localDate(date, startTime) : null
      const end = date ? localDate(date, endTime) : null
      const colleagues = assignments
        .filter((a) => a.slotId === slot.id && a.volunteerId !== volunteerId)
        .map((a) => names.get(a.volunteerId))
        .filter((n): n is string => n !== undefined)
        .sort((a, b) => a.localeCompare(b, 'fr'))
      entries.push({
        row: { slotId: slot.id, postId: post.id, postName: post.name, location: post.location, day, startTime, endTime, colleagues, past: end !== null && end <= now },
        start,
        end,
      })
    }
  }

  const byTime = (a: { row: MySlotRow }, b: { row: MySlotRow }) => a.row.startTime.localeCompare(b.row.startTime)
  const grouped = days
    .map((d) => ({ day: d.name, date: d.date, entries: entries.filter((e) => e.row.day === d.name).sort(byTime) }))
    .filter((g) => g.entries.length > 0)

  const ordered = grouped.flatMap((g) => g.entries)
  let next: MySlots['next'] = null
  if (view.editionDays.length === 0) {
    if (ordered.length > 0) next = { row: ordered[0].row, label: null }
  } else {
    const found = ordered.find((e) => e.start && e.end && !e.row.past)
    if (found) next = { row: found.row, label: relativeLabel(found.start!, found.end!, now) }
  }
  return { next, days: grouped.map((g) => ({ day: g.day, date: g.date, rows: g.entries.map((e) => e.row) })) }
}
