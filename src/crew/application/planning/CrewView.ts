import type { AccountLink } from '../../domain/accounts/AccountLink'
import type { Presence } from '../../domain/model/Presence'

export interface SlotWindowView { day: string; startTime: string; endTime: string }
export interface SlotView { id: string; postId: string; window: SlotWindowView }
export interface PostView { id: string; name: string; minVolunteers: number; location: string; slots: SlotView[] }
export interface VolunteerView { id: string; name: string }
export interface AssignmentView { id: string; volunteerId: string; slotId: string; window?: SlotWindowView }
export interface ScheduleView { id: string; editionId: string; assignments: AssignmentView[] }

/** Typed projected `crew` state (mirrors the server projection without importing it). */
export interface CrewView {
  volunteers: VolunteerView[]
  posts: PostView[]
  schedule: ScheduleView | null
  accountLinks: AccountLink[]
  presences: Record<string, Record<string, Presence>>
  editionDays: string[]
}

/** Completes the fields missing from states projected from old logs. */
export function toCrewView(data: unknown): CrewView {
  const raw = (data ?? {}) as Partial<Record<keyof CrewView, unknown>> & { posts?: Partial<PostView>[] }
  const posts = ((raw.posts ?? []) as Partial<PostView>[]).map((p) => ({
    id: p.id as string,
    name: p.name as string,
    minVolunteers: p.minVolunteers as number,
    location: p.location ?? '',
    slots: p.slots ?? [],
  }))
  return {
    volunteers: (raw.volunteers as VolunteerView[] | undefined) ?? [],
    posts,
    schedule: (raw.schedule as ScheduleView | null | undefined) ?? null,
    accountLinks: (raw.accountLinks as AccountLink[] | undefined) ?? [],
    presences: (raw.presences as CrewView['presences'] | undefined) ?? {},
    editionDays: (raw.editionDays as string[] | undefined) ?? [],
  }
}
