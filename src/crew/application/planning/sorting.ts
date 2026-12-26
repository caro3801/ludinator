const POST_SORTS = ['name', 'todo'] as const
const VOLUNTEER_SORTS = ['name', 'hours-asc', 'hours-desc', 'conflicts'] as const

export type PostSort = (typeof POST_SORTS)[number]
export type VolunteerSort = (typeof VOLUNTEER_SORTS)[number]
/** The order of each list of the planning (the Déroulé is always in time order). */
export interface PlanningSort { posts: PostSort; volunteers: VolunteerSort }

export const DEFAULT_SORT: PlanningSort = { posts: 'name', volunteers: 'name' }

/** Any stored or received value: an unknown or invalid field falls back to the name. */
export function parsePlanningSort(raw: unknown): PlanningSort {
  const { posts, volunteers } = (raw ?? {}) as Record<keyof PlanningSort, unknown>
  return {
    posts: POST_SORTS.find(s => s === posts) ?? DEFAULT_SORT.posts,
    volunteers: VOLUNTEER_SORTS.find(s => s === volunteers) ?? DEFAULT_SORT.volunteers,
  }
}
