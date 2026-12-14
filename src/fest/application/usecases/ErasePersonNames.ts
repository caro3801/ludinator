import { PersonNamesErased } from '../../domain/events'

/** Erases every participant name (the registry); counters and registrations stay. */
export class ErasePersonNames {
  execute(): PersonNamesErased {
    return new PersonNamesErased()
  }
}
