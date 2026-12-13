// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import './adapters/ui/FestScreen'
import type { FestScreen } from './adapters/ui/FestScreen'
import { wireFest, type FestWs } from './wireFest'
import { EntryLog } from './domain/model/EntryLog'
import { CURRENT_EDITION } from '../shared/edition'

vi.mock('chart.js/auto', () => ({ default: class { destroy = vi.fn(); update = vi.fn(); data = { labels: [], datasets: [{ data: [] }, { data: [] }] } } }))

class FakeWs implements FestWs {
  connected = true
  send = vi.fn().mockResolvedValue({})
  sendNow = vi.fn().mockResolvedValue({})
  pendingCommands = vi.fn().mockReturnValue([])
  onConnectionChange = vi.fn()
  onCommandRejected = vi.fn()
  handlers = new Map<string, (data: unknown) => void>()
  onState = vi.fn((module: string, cb: (data: unknown) => void) => { this.handlers.set(module, cb) })
  emit(module: string, data: unknown): void { this.handlers.get(module)!(data) }
}

function mount(ws = new FakeWs()) {
  const screen = document.createElement('fest-screen') as FestScreen
  screen.viewStore = { load: () => 'programme', save: () => {} }
  screen.toast = vi.fn()
  document.body.append(screen)
  wireFest(screen, { user: { id: 'u', name: 'Léa', role: 'staff' }, ws })
  return { screen, ws }
}

const festState = (entryLog: unknown = null) => ({
  activities: [{ id: 'a1', name: 'Tournoi', location: null, slots: [] }],
  entryLog,
})

afterEach(() => document.body.replaceChildren())

describe('wireFest', () => {
  it('fills editionDays and view whichever state arrives first', () => {
    for (const order of [['crew', 'fest'], ['fest', 'crew']]) {
      document.body.replaceChildren()
      const { screen, ws } = mount()
      for (const module of order) ws.emit(module, module === 'crew' ? { editionDays: ['2026-07-04'] } : festState())
      expect(screen.editionDays).toEqual(['2026-07-04'])
      expect(screen.view.activities.map(a => a.name)).toEqual(['Tournoi'])
    }
  })

  it('sends screen commands through ws.send on the fest module', async () => {
    const { screen, ws } = mount()
    await screen.send('CreateActivity', { name: 'x' })
    expect(ws.send).toHaveBeenCalledWith('fest', 'CreateActivity', { name: 'x' })
  })

  it('mounts the legacy counter and chart in their panes and refreshes them from the state', () => {
    const { screen, ws } = mount()
    const log = EntryLog.create(CURRENT_EDITION.id)
    log.addSubCounter('Samedi')
    ws.emit('fest', festState(log.toJSON()))
    expect(screen.entriesPane.querySelector('fest-entry-counter')!.textContent).toContain('Samedi')
    expect(screen.attendancePane.querySelector('fest-attendance-chart')).not.toBeNull()
  })

  it('refreshes the chart with the latest entry log when switching to « Fréquentation »', () => {
    const { screen, ws } = mount()
    const chart = screen.attendancePane.querySelector('fest-attendance-chart') as HTMLElement & { refresh: (l: unknown) => void }
    const spy = vi.spyOn(chart, 'refresh')
    const log = EntryLog.create(CURRENT_EDITION.id)
    log.addSubCounter('Samedi')
    ws.emit('fest', festState(log.toJSON()))
    spy.mockClear()
    screen.dispatchEvent(new CustomEvent('section-change', { detail: { section: 'programme' } }))
    expect(spy).not.toHaveBeenCalled()
    screen.dispatchEvent(new CustomEvent('section-change', { detail: { section: 'attendance' } }))
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy.mock.calls[0][0]).toBeInstanceOf(EntryLog)
  })
})
