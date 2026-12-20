import type { EntryView } from './application/programme/FestView'

interface ChartElement extends HTMLElement {
  refresh(log: { allBatches: { timestamp: number; adults: number; children: number }[] }): void
}

/**
 * The legacy attendance chart (kept as it is until plan 3): returns what presents the projected
 * entries to it in its old shape, one batch per entry stamped with its click time.
 */
export function wireLegacyAttendance(deps: { chart: ChartElement }): (entries: readonly EntryView[]) => void {
  const { chart } = deps
  return entries => {
    chart.refresh({ allBatches: entries.map(e => ({ timestamp: e.recordedAt, adults: e.adults, children: e.children })) })
  }
}
