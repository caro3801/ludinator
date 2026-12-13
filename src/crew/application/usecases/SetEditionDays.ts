import { EditionDaysSet } from '../../domain/events'
import { ValidationError } from '../../domain/errors/ValidationError'
import { compareDays } from '../../../shared/edition/dayOrder'
import { dayNameOf, isIsoDate } from '../../../shared/edition/editionDays'

interface SetEditionDaysParams {
  dates: string[]
  /** Current posts: a day cannot be removed while one of their slots is on it. */
  /** Days configured before this change: only removing one of them can be blocked by its slots. */
  currentDates: string[]
  /** Day name of every Fest slot: they count with the Crew slots. */
  otherSlotDays: readonly string[]
  posts: { slots: { window: { day: string } }[] }[]
}

export class SetEditionDays {
  execute({ dates, posts, currentDates, otherSlotDays }: SetEditionDaysParams): EditionDaysSet {
    for (const date of dates) {
      if (!isIsoDate(date)) throw new ValidationError('Date invalide')
    }
    const sorted = [...dates].sort()
    if (new Set(sorted).size !== sorted.length) throw new ValidationError('Deux jours portent le même nom')
    const names = sorted.map(dayNameOf)
    if (new Set(names).size !== sorted.length) throw new ValidationError('Deux jours portent le même nom')

    const previous = currentDates.map(dayNameOf)
    const counts = new Map<string, number>()
    for (const post of posts) {
      for (const { window } of post.slots) {
        const day = window.day.trim().toLowerCase()
        if (previous.includes(day) && !names.includes(day)) counts.set(day, (counts.get(day) ?? 0) + 1)
      }
    }
    for (const slotDay of otherSlotDays) {
      const day = slotDay.trim().toLowerCase()
      if (previous.includes(day) && !names.includes(day)) counts.set(day, (counts.get(day) ?? 0) + 1)
    }
    const [day, count] = [...counts].sort(([a], [b]) => compareDays(a, b))[0] ?? []
    if (day !== undefined && count !== undefined) {
      const noun = count === 1 ? '1 créneau' : `${count} créneaux`
      throw new ValidationError(`Ce jour a encore ${noun} : supprime-les ou déplace-les d'abord.`)
    }
    return new EditionDaysSet({ dates: sorted })
  }
}
