import type { CrewView } from './CrewView'
import { slotStatus } from './filters'
import { hoursByVolunteer } from './volunteersView'

export interface VolunteerHoursRow { id: string; name: string; hours: number }
export interface PostFillRow { postId: string; name: string; complete: number; total: number }

/** Every volunteer with their assigned hours: most hours first, then by name. */
export function volunteerHours(view: CrewView): VolunteerHoursRow[] {
  const hours = hoursByVolunteer(view)
  return view.volunteers
    .map((v) => ({ id: v.id, name: v.name, hours: hours.get(v.id) ?? 0 }))
    .sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name, 'fr'))
}

/** Per post, in view order: slots that reached the minimum over all its slots. */
export function postFill(view: CrewView): PostFillRow[] {
  return view.posts.map((post) => ({
    postId: post.id,
    name: post.name,
    complete: post.slots.filter((s) => slotStatus(view, s.id).complete).length,
    total: post.slots.length,
  }))
}
