import { EntryLog, type EntryLogData } from './domain/model/EntryLog'
import { CURRENT_EDITION } from '../shared/edition'
import { shellToast } from '../shared/ui/dom'
import type { ToastOptions } from '../design-system/components/DsToaster'
import type { WsClient } from '../client/WsClient'

type Send = Pick<WsClient, 'send'>

interface CounterElement extends HTMLElement {
  editionId: string
  refresh(log: unknown): void
  addSubCounterUseCase: unknown
  removeSubCounterUseCase: unknown
  recordSubCounterEntriesUseCase: unknown
  updateSubCounterBatchUseCase: unknown
  deleteSubCounterBatchUseCase: unknown
}

interface ChartElement extends HTMLElement {
  refresh(log: unknown): void
}

/**
 * The legacy entry counter and attendance chart (kept as they are until plan 3): wires their use cases to
 * the connection and returns what refreshes both from the projected `entryLog`.
 */
export function wireLegacyEntries(deps: {
  counter: CounterElement
  chart: ChartElement
  ws: Send
  toast?: (options: ToastOptions) => void
}): (entryLog: unknown) => void {
  const { counter, chart, ws } = deps
  const toast = deps.toast ?? shellToast

  counter.editionId = CURRENT_EDITION.id
  counter.addSubCounterUseCase = {
    execute: async ({ label }: { label: string }): Promise<unknown> =>
      ws.send('fest', 'AddSubCounter', { label }),
  }
  counter.removeSubCounterUseCase = {
    execute: async ({ subCounterId }: { subCounterId: string }): Promise<unknown> =>
      ws.send('fest', 'RemoveSubCounter', { subCounterId }),
  }
  counter.recordSubCounterEntriesUseCase = {
    execute: async ({ subCounterId, adults, children, families }: { subCounterId: string; adults: number; children: number; families: number }): Promise<unknown> =>
      ws.send('fest', 'RecordSubCounterEntries', { subCounterId, adults, children, families }),
  }
  counter.updateSubCounterBatchUseCase = {
    execute: async ({ subCounterId, batchId, adults, children, families }: { subCounterId: string; batchId: string; adults: number; children: number; families: number }): Promise<unknown> =>
      ws.send('fest', 'UpdateSubCounterBatch', { subCounterId, batchId, adults, children, families }),
  }
  counter.deleteSubCounterBatchUseCase = {
    execute: async ({ subCounterId, batchId }: { subCounterId: string; batchId: string }): Promise<unknown> =>
      ws.send('fest', 'DeleteSubCounterBatch', { subCounterId, batchId }),
  }

  counter.addEventListener('fest-error', e => {
    toast({ message: (e as CustomEvent<{ message: string }>).detail.message })
  })

  return entryLog => {
    const log = entryLog ? EntryLog.fromJSON(entryLog as EntryLogData) : null
    counter.refresh(log)
    chart.refresh(log)
  }
}
