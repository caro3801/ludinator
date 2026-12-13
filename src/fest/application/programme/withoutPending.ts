import type { FestView } from './FestView'

/** Ids of items whose deletion is announced by a toast but not sent yet. */
export interface PendingFestIds {
  activities?: ReadonlySet<string>
  slots?: ReadonlySet<string>
}

const isEmpty = (ids?: ReadonlySet<string>): boolean => !ids || ids.size === 0

/**
 * The view as if the pending deletions were already done: hidden activities (with their slots) and
 * hidden slots disappear. Pure; the input is untouched and returned as is when nothing is pending.
 */
export function withoutPendingFest(view: FestView, pending: PendingFestIds): FestView {
  if (isEmpty(pending.activities) && isEmpty(pending.slots)) return view
  const hiddenSlot = (id: string) => pending.slots?.has(id) ?? false
  const activities = view.activities
    .filter(a => !pending.activities?.has(a.id))
    .map(a => a.slots.some(s => hiddenSlot(s.id)) ? { ...a, slots: a.slots.filter(s => !hiddenSlot(s.id)) } : a)
  return { ...view, activities }
}
