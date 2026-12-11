import { EditionDaysSet } from '../../domain/events'
import { ValidationError } from '../../domain/errors/ValidationError'
import { compareDays } from '../../domain/utils/dayOrder'
import { dayNameOf, isIsoDate } from '../../domain/edition/editionDays'

interface SetEditionDaysParams {
  dates: string[]
  /** Current posts: a day cannot be removed while one of their slots is on it. */
  posts: { slots: { window: { day: string } }[] }[]
}

export class SetEditionDays {
  execute({ dates, posts }: SetEditionDaysParams): EditionDaysSet {
    for (const date of dates) {
      if (!isIsoDate(date)) throw new ValidationError('Date invalide')
    }
    const sorted = [...dates].sort()
    if (new Set(sorted).size !== sorted.length) throw new ValidationError('Deux jours portent le même nom')
    const names = sorted.map(dayNameOf)
    if (new Set(names).size !== sorted.length) throw new ValidationError('Deux jours portent le même nom')

    const counts = new Map<string, number>()
    for (const post of posts) {
      for (const { window } of post.slots) {
        if (!names.includes(window.day)) counts.set(window.day, (counts.get(window.day) ?? 0) + 1)
      }
    }
    const [day, count] = [...counts].sort(([a], [b]) => compareDays(a, b))[0] ?? []
    if (day !== undefined && count !== undefined) {
      const noun = count === 1 ? '1 créneau' : `${count} créneaux`
      throw new ValidationError(`Ce jour a encore ${noun} : supprime-les ou déplace-les d'abord.`)
    }
    return new EditionDaysSet({ dates: sorted })
  }
}
