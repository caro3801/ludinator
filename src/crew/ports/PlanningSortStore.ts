import type { PlanningSort } from '../application/planning/sorting'

/** Remembers, per device, how the lists of the planning were last sorted. */
export interface PlanningSortStore {
  load(): PlanningSort
  save(sort: PlanningSort): void
}
