import type { CrewView } from './CrewView'
import { deroule } from './deroule'
import type { PlanningFilters } from './filters'
import { postsView } from './postsView'
import { matchingVolunteers } from './volunteersView'

export type CountedList = 'posts' | 'volunteers' | 'deroule'

/** What a list shows, out of everything it could show. */
export interface ListCount { shown: number; total: number }

/** Posts, volunteers or, in the Déroulé, slots (only those shown: their total says nothing useful there). */
export function countOf(list: CountedList, view: CrewView, filters: PlanningFilters): ListCount {
  if (list === 'posts') return { shown: postsView(view, filters).length, total: view.posts.length }
  if (list === 'volunteers') return { shown: matchingVolunteers(view, filters).length, total: view.volunteers.length }
  const shown = deroule(view, filters).reduce((n, day) => n + day.rows.length, 0)
  return { shown, total: shown }
}

/** « (5) », or « (3 sur 5) » when something is hidden. */
export function countTitle({ shown, total }: ListCount): string {
  return shown === total ? `(${total})` : `(${shown} sur ${total})`
}

const NOUNS: Record<CountedList, readonly [one: string, many: string]> = {
  posts: ['poste', 'postes'],
  volunteers: ['bénévole', 'bénévoles'],
  deroule: ['créneau', 'créneaux'],
}

/** « 5 postes », « 1 bénévole sur 6 », or « Aucun résultat ». */
export function countLabel(list: CountedList, { shown, total }: ListCount): string {
  if (shown === 0) return 'Aucun résultat'
  const [one, many] = NOUNS[list]
  return `${shown} ${shown < 2 ? one : many}${shown === total ? '' : ` sur ${total}`}`
}
