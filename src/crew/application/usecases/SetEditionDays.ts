import { EditionDaysSet } from '../../domain/events'
import { ValidationError } from '../../domain/errors/ValidationError'
import { dayNameOf, isIsoDate } from '../../domain/edition/editionDays'

export class SetEditionDays {
  execute({ dates }: { dates: string[] }): EditionDaysSet {
    for (const date of dates) {
      if (!isIsoDate(date)) throw new ValidationError('Date invalide')
    }
    const sorted = [...dates].sort()
    if (new Set(sorted).size !== sorted.length) throw new ValidationError('Deux jours portent le même nom')
    if (new Set(sorted.map(dayNameOf)).size !== sorted.length) throw new ValidationError('Deux jours portent le même nom')
    return new EditionDaysSet({ dates: sorted })
  }
}
