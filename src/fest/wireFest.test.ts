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
  connectionHandlers: Array<(info: { connected: boolean; queueLength: number }) => void> = []
  onConnectionChange = vi.fn((cb: (info: { connected: boolean; queueLength: number }) => void) => { this.connectionHandlers.push(cb) })
  rejectionHandlers: Array<(r: { module: string; action: string; error: string; id?: string; payload?: unknown }) => void> = []
  onCommandRejected = vi.fn((cb: (r: { module: string; action: string; error: string; id?: string; payload?: unknown }) => void) => { this.rejectionHandlers.push(cb) })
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

  const register = (registrationId: string, personName: string) => ({
    id: `cmd-${registrationId}`, module: 'fest', action: 'RegisterToActivity', timestamp: 0,
    payload: { activityId: 'a1', slotId: 's1', registrationId, personName },
  })
  const slotState = (registrations: unknown[] = []) => ({
    activities: [{ id: 'a1', name: 'Tournoi', location: null, slots: [
      { id: 's1', day: 'samedi', startTime: '15:00', endTime: '17:00', max: 1, registrations },
    ] }],
    entryLog: null,
  })
  const pendingText = (screen: FestScreen) => screen.querySelector('details[data-slot-id="s1"]')?.textContent ?? ''

  it('shows the queued registrations at start (queue kept across a reload)', () => {
    const ws = new FakeWs()
    ws.pendingCommands.mockReturnValue([register('r1', 'Jade')])
    const { screen } = mount(ws)
    ws.emit('fest', slotState())
    expect(pendingText(screen)).toContain('Jade')
    expect(pendingText(screen)).toContain('à envoyer')
  })

  it('reads the queue again on every connection change', () => {
    const { screen, ws } = mount()
    ws.emit('fest', slotState())
    ws.pendingCommands.mockReturnValue([register('r1', 'Jade')])
    ws.connectionHandlers.forEach(h => h({ connected: false, queueLength: 1 }))
    expect(pendingText(screen)).toContain('à envoyer')
  })

  it('legacy counter errors go through screen.toast', () => {
    const { screen } = mount()
    screen.entriesPane.firstElementChild!.dispatchEvent(new CustomEvent('fest-error', { detail: { message: 'Oups' } }))
    expect(screen.toast).toHaveBeenCalledWith({ message: 'Oups' })
  })

  it('tells the screen whether the connection is up, on every connection change', () => {
    const { screen, ws } = mount()
    expect(screen.online).toBe(true)
    ws.connected = false
    ws.connectionHandlers.forEach(h => h({ connected: false, queueLength: 0 }))
    expect(screen.online).toBe(false)
  })

  it('toasts once a queued registration accepted on the waitlist', () => {
    const { screen, ws } = mount()
    ws.emit('fest', slotState())
    ws.pendingCommands.mockReturnValue([register('r1', 'Jade')])
    ws.connectionHandlers.forEach(h => h({ connected: true, queueLength: 1 }))
    ws.pendingCommands.mockReturnValue([])
    ws.connectionHandlers.forEach(h => h({ connected: true, queueLength: 0 }))
    const state = slotState([{ id: 'r0' }, { id: 'r1', waitlisted: true, rank: 1 }])
    ws.emit('fest', state)
    ws.emit('fest', state)
    expect(screen.toast).toHaveBeenCalledTimes(1)
    expect(screen.toast).toHaveBeenCalledWith({ message: "Jade est en liste d'attente (1re) pour Tournoi 15:00" })
    expect(pendingText(screen)).not.toContain('à envoyer')
  })

  it('routes a refused fest RegisterToActivity to the screen, and only that one', () => {
    const { screen, ws } = mount()
    ws.emit('fest', slotState())
    ws.pendingCommands.mockReturnValue([register('r1', 'Jade')])
    ws.connectionHandlers.forEach(h => h({ connected: true, queueLength: 1 }))
    ws.pendingCommands.mockReturnValue([])
    const refused = register('r1', 'Jade')
    ws.rejectionHandlers.forEach(h => h({ module: 'crew', action: 'RegisterToActivity', error: 'boom', payload: refused.payload }))
    ws.rejectionHandlers.forEach(h => h({ module: 'fest', action: 'CancelRegistration', error: 'boom', payload: refused.payload }))
    expect(screen.toast).not.toHaveBeenCalled()
    ws.rejectionHandlers.forEach(h => h({ module: 'fest', action: 'RegisterToActivity', error: 'Slot not found: s1', id: refused.id, payload: refused.payload }))
    expect(screen.toast).toHaveBeenCalledWith({ message: "Jade non inscrit·e : cet élément n'existe plus." })
    expect(pendingText(screen)).not.toContain('à envoyer')
  })
})
