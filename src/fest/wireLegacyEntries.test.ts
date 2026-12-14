// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'
import { wireLegacyEntries } from './wireLegacyEntries'
import { EntryLog } from './domain/model/EntryLog'
import { CURRENT_EDITION } from '../shared/edition'

type UseCase = { execute(p: never): Promise<unknown> }
type Counter = HTMLElement & { refresh: Mock<(log: unknown) => void>; editionId: string; addSubCounterUseCase: UseCase; removeSubCounterUseCase: UseCase; recordSubCounterEntriesUseCase: UseCase; updateSubCounterBatchUseCase: UseCase; deleteSubCounterBatchUseCase: UseCase }

function setup() {
  const counter = document.createElement('div') as unknown as Counter
  counter.refresh = vi.fn<(log: unknown) => void>()
  const chart = Object.assign(document.createElement('div'), { refresh: vi.fn() })
  const ws = { send: vi.fn().mockResolvedValue({}) }
  const toast = vi.fn()
  const refresh = wireLegacyEntries({ counter, chart, ws, toast })
  return { counter, chart, ws, toast, refresh }
}

afterEach(() => document.body.replaceChildren())

describe('wireLegacyEntries', () => {
  it('uses the current edition', () => {
    expect(setup().counter.editionId).toBe(CURRENT_EDITION.id)
  })

  it('refreshes counter and chart with the entry log, or with null', () => {
    const { counter, chart, refresh } = setup()
    const log = EntryLog.create(CURRENT_EDITION.id)
    log.addSubCounter('Samedi')
    refresh(log.toJSON())
    const received = counter.refresh.mock.calls[0][0] as EntryLog
    expect(received.subCounters.map(s => s.label)).toEqual(['Samedi'])
    expect(chart.refresh.mock.calls[0][0]).toBeInstanceOf(EntryLog)
    refresh(null)
    expect(counter.refresh).toHaveBeenLastCalledWith(null)
    expect(chart.refresh).toHaveBeenLastCalledWith(null)
  })

  it('still sends AddSubCounter for « + Ajouter »', async () => {
    const { counter, ws } = setup()
    await (counter.addSubCounterUseCase as { execute(p: { label: string }): Promise<unknown> }).execute({ label: 'Dimanche' })
    expect(ws.send).toHaveBeenCalledWith('fest', 'AddSubCounter', { label: 'Dimanche' })
  })

  it('sends the other counter commands too', async () => {
    const { counter, ws } = setup()
    const c = counter as unknown as Record<string, { execute(p: unknown): Promise<unknown> }>
    await c.recordSubCounterEntriesUseCase.execute({ subCounterId: 's', adults: 1, children: 2, families: 3 })
    expect(ws.send).toHaveBeenCalledWith('fest', 'RecordSubCounterEntries', { subCounterId: 's', adults: 1, children: 2, families: 3 })
    await c.removeSubCounterUseCase.execute({ subCounterId: 's' })
    expect(ws.send).toHaveBeenCalledWith('fest', 'RemoveSubCounter', { subCounterId: 's' })
    await c.deleteSubCounterBatchUseCase.execute({ subCounterId: 's', batchId: 'b' })
    expect(ws.send).toHaveBeenCalledWith('fest', 'DeleteSubCounterBatch', { subCounterId: 's', batchId: 'b' })
    await c.updateSubCounterBatchUseCase.execute({ subCounterId: 's', batchId: 'b', adults: 1, children: 0, families: 0 })
    expect(ws.send).toHaveBeenCalledWith('fest', 'UpdateSubCounterBatch', { subCounterId: 's', batchId: 'b', adults: 1, children: 0, families: 0 })
  })

  it('turns fest-error events into a shell toast', () => {
    const { counter, toast } = setup()
    document.body.append(counter)
    counter.dispatchEvent(new CustomEvent('fest-error', { detail: { message: 'Oups' }, bubbles: true }))
    expect(toast).toHaveBeenCalledWith({ message: 'Oups' })
  })
})
