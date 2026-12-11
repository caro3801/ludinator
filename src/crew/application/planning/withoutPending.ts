import type { CrewView } from './CrewView'

/** Ids of items whose deletion is announced by a toast but not sent yet. */
export interface PendingIds {
  posts?: ReadonlySet<string>
  slots?: ReadonlySet<string>
  volunteers?: ReadonlySet<string>
}

const isEmpty = (ids?: ReadonlySet<string>): boolean => !ids || ids.size === 0

/**
 * The view as if the pending deletions were already done: hidden posts (with their slots),
 * hidden slots and hidden volunteers disappear, with their assignments. Pure; the input is untouched
 * and returned as is when nothing is pending.
 */
export function withoutPending(view: CrewView, pending: PendingIds): CrewView {
  if (isEmpty(pending.posts) && isEmpty(pending.slots) && isEmpty(pending.volunteers)) return view
  const hiddenPost = (id: string) => pending.posts?.has(id) ?? false
  const hiddenSlot = (id: string) => pending.slots?.has(id) ?? false
  const hiddenVolunteer = (id: string) => pending.volunteers?.has(id) ?? false

  const hiddenSlotIds = new Set(view.posts.flatMap(post =>
    post.slots.filter(slot => hiddenPost(post.id) || hiddenSlot(slot.id)).map(slot => slot.id)))
  const posts = view.posts
    .filter(post => !hiddenPost(post.id))
    .map(post => post.slots.some(slot => hiddenSlot(slot.id))
      ? { ...post, slots: post.slots.filter(slot => !hiddenSlot(slot.id)) }
      : post)
  const schedule = view.schedule && {
    ...view.schedule,
    assignments: view.schedule.assignments.filter(a => !hiddenSlotIds.has(a.slotId) && !hiddenVolunteer(a.volunteerId)),
  }
  return { ...view, posts, schedule, volunteers: view.volunteers.filter(v => !hiddenVolunteer(v.id)) }
}
