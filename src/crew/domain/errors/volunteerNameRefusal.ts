import { VOLUNTEER_NAME_TOO_LONG } from '../model/VolunteerName'

const HOMONYM = /^Un bénévole avec le nom .* existe déjà\.$/

/** True for the homonym refusal (« Un bénévole avec le nom "…" existe déjà. »). */
export function isHomonymRefusal(message: string): boolean {
  return HOMONYM.test(message)
}

/** True for the volunteer-name refusals the domain writes in French (homonym, too long): screens show them as they are. */
export function isVolunteerNameRefusal(message: string): boolean {
  return message === VOLUNTEER_NAME_TOO_LONG || isHomonymRefusal(message)
}
