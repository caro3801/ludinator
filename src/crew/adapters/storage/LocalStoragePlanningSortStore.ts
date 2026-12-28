import { DEFAULT_SORT, parsePlanningSort, type PlanningSort } from '../../application/planning/sorting'
import type { PlanningSortStore } from '../../ports/PlanningSortStore'

/** Per device, not per account, like the last pane of the Fest screen. */
const STORAGE_KEY = 'ludinator:crew:sort'

export class LocalStoragePlanningSortStore implements PlanningSortStore {
  constructor(private readonly injected?: Storage) {}

  load(): PlanningSort {
    const storage = this.resolveStorage()
    if (!storage) return DEFAULT_SORT
    try {
      return parsePlanningSort(JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null'))
    } catch {
      return DEFAULT_SORT
    }
  }

  save(sort: PlanningSort): void {
    const storage = this.resolveStorage()
    if (!storage) return
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(sort))
    } catch {
      // Storage refused the write (quota, privacy mode): the choice just is not remembered.
    }
  }

  private resolveStorage(): Storage | null {
    if (this.injected) return this.injected
    try {
      return globalThis.localStorage ?? null
    } catch {
      return null
    }
  }
}
