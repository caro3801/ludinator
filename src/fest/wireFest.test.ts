// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import './adapters/ui/FestScreen'
import '../design-system/components/DsToaster'
import type { FestScreen } from './adapters/ui/FestScreen'
import { wireFest, type FestWs } from './wireFest'
import { FakeSocket, fakeConnection } from '../client/testing/fakeSocket'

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

const festState = (entries: unknown[] = []) => ({
  activities: [{ id: 'a1', name: 'Tournoi', location: null, slots: [] }],
  entries,
})
const ENTRY = { id: 'e-1', adults: 2, children: 1, recordedAt: 1_000 }
const total = (screen: FestScreen) => screen.entryCounter.querySelector('.ds-figures__value')?.textContent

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

  it('shows the projected entries in the « Entrées » counter', () => {
    const { screen, ws } = mount()
    ws.emit('fest', festState([ENTRY]))
    expect(screen.entriesPane.querySelector('entry-counter')).toBe(screen.entryCounter)
    expect(total(screen)).toBe('3')
  })

  it('gives the projected entries and the festival days to the « Fréquentation » view, and no legacy chart', () => {
    const { screen, ws } = mount()
    const sunday = { id: 'e-2', adults: 1, children: 0, recordedAt: new Date(2026, 6, 5, 0, 30).getTime() }
    ws.emit('fest', festState([sunday]))
    ws.emit('crew', { editionDays: ['2026-07-04'] })
    expect(screen.attendancePane.querySelector('attendance-view')).toBe(screen.attendance)
    expect(screen.attendancePane.querySelector('fest-attendance-chart')).toBeNull()
    expect(screen.attendance.view.entries).toEqual([sunday])
    expect(screen.attendance.editionDays).toEqual(['2026-07-04'])
    expect(screen.attendance.querySelector('table caption')?.textContent).toBe('Entrées par heure, Dimanche 5 juillet')
  })

  const register = (registrationId: string, personName: string) => ({
    id: `cmd-${registrationId}`, module: 'fest', action: 'RegisterToActivity', timestamp: 0,
    payload: { activityId: 'a1', slotId: 's1', registrationId, personName },
  })
  const slotState = (registrations: unknown[] = []) => ({
    activities: [{ id: 'a1', name: 'Tournoi', location: null, slots: [
      { id: 's1', day: 'samedi', startTime: '15:00', endTime: '17:00', max: 1, registrations },
    ] }],
    entries: [],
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

  it('tells the screen whether the connection is up, on every connection change', () => {
    const { screen, ws } = mount()
    expect(screen.online).toBe(true)
    ws.connected = false
    ws.connectionHandlers.forEach(h => h({ connected: false, queueLength: 0 }))
    expect(screen.online).toBe(false)
  })

  it('a connection in progress is loading, not lost; a cut is lost, until the connection is back', () => {
    const ws = new FakeWs()
    ws.connected = false
    const { screen } = mount(ws)
    expect(screen.connectionLost).toBe(false)
    ws.connectionHandlers.forEach(h => h({ connected: false, queueLength: 0 }))
    expect(screen.connectionLost).toBe(true)
    ws.connected = true
    ws.connectionHandlers.forEach(h => h({ connected: true, queueLength: 0 }))
    expect(screen.connectionLost).toBe(false)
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
    expect(screen.toast).toHaveBeenCalledWith({ message: "Jade est en liste d'attente (1re) pour Tournoi 15:00", waitForAction: true })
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
    expect(screen.toast).not.toHaveBeenCalled()
    ws.rejectionHandlers.forEach(h => h({ module: 'fest', action: 'RegisterToActivity', error: 'Slot not found: s1', id: refused.id, payload: refused.payload }))
    expect(screen.toast).toHaveBeenCalledWith({ message: "Jade non inscrit·e : cet élément n'existe plus.", waitForAction: true })
    expect(pendingText(screen)).not.toContain('à envoyer')
  })

  it('shows a queued cancellation « à envoyer », and the row back to normal once refused', () => {
    const cancel = { id: 'cmd-c', module: 'fest', action: 'CancelRegistration', timestamp: 0, payload: { activityId: 'a1', slotId: 's1', registrationId: 'r0' } }
    const ws = new FakeWs()
    ws.pendingCommands.mockReturnValue([cancel])
    const { screen } = mount(ws)
    ws.emit('fest', slotState([{ id: 'r0', personName: 'Noé' }]))
    expect(pendingText(screen)).toContain('désinscription à envoyer')
    ws.pendingCommands.mockReturnValue([])
    ws.rejectionHandlers.forEach(h => h({ module: 'fest', action: 'CancelRegistration', error: 'boom', id: cancel.id, payload: cancel.payload }))
    expect(pendingText(screen)).not.toContain('à envoyer')
    expect(screen.toast).toHaveBeenCalledWith({ message: 'Noé non désinscrit·e : action impossible.', waitForAction: true })
  })

  it('reads the queue again when a queued correction is refused', () => {
    const update = { id: 'cmd-u', module: 'fest', action: 'UpdateRegistration', timestamp: 0, payload: { activityId: 'a1', slotId: 's1', registrationId: 'r0', personName: 'Marius' } }
    const ws = new FakeWs()
    ws.pendingCommands.mockReturnValue([update])
    const { screen } = mount(ws)
    ws.emit('fest', slotState([{ id: 'r0', personName: 'Noé' }]))
    expect(pendingText(screen)).toContain('Marius')
    ws.pendingCommands.mockReturnValue([])
    ws.rejectionHandlers.forEach(h => h({ module: 'fest', action: 'UpdateRegistration', error: 'boom', id: update.id, payload: update.payload }))
    expect(pendingText(screen)).toContain('Noé')
    expect(pendingText(screen)).not.toContain('à envoyer')
    expect(screen.toast).toHaveBeenCalledWith({ message: 'Noé non corrigé·e : action impossible.', waitForAction: true })
  })
})

describe('wireFest › entry counter', () => {
  const record = (entryId: string, adults = 2) => ({
    id: `cmd-${entryId}`, module: 'fest', action: 'RecordEntry', timestamp: 0,
    payload: { entryId, adults, children: 0, recordedAt: 2_000 },
  })
  const STALE = "Entry recorded before the last reset"
  const validate = (screen: FestScreen) =>
    [...screen.entryCounter.querySelectorAll('button')].find(b => b.textContent?.startsWith("Valider l'entrée"))!
  const toastMessages = (screen: FestScreen) => (screen.toast as ReturnType<typeof vi.fn>).mock.calls.map(c => (c[0] as { message: string }).message)

  it('sends the counter\'s RecordEntry through ws.send on the fest module', () => {
    const { screen, ws } = mount()
    ws.emit('fest', festState())
    validate(screen).click()
    expect(ws.send).toHaveBeenCalledWith('fest', 'RecordEntry', expect.objectContaining({ adults: 1, children: 0 }))
  })

  it('counts the queued entries, read again on every connection change and every state', () => {
    const { screen, ws } = mount()
    ws.emit('fest', festState([ENTRY]))
    ws.pendingCommands.mockReturnValue([record('q1')])
    ws.connectionHandlers.forEach(h => h({ connected: false, queueLength: 1 }))
    expect(total(screen)).toBe('5')
    ws.pendingCommands.mockReturnValue([])
    ws.emit('fest', festState([ENTRY, { id: 'q1', adults: 2, children: 0, recordedAt: 2_000 }]))
    expect(total(screen)).toBe('5') // in the state now, counted once
  })

  it('reads the queue right after a validation (written synchronously)', () => {
    const { screen, ws } = mount()
    ws.emit('fest', festState())
    ws.connected = false
    ws.send.mockImplementation((_m: string, action: string, payload: unknown) => {
      ws.pendingCommands.mockReturnValue([{ id: 'c', module: 'fest', action, payload, timestamp: 0 }])
      return new Promise(() => {})
    })
    validate(screen).click()
    expect(total(screen)).toBe('1')
    expect(screen.entryCounter.querySelector('ul.ds-list .ds-list__meta')?.textContent).toBe('à envoyer')
  })

  it('tells a refused queued entry with the Fest message, and the totals drop it', () => {
    const { screen, ws } = mount()
    ws.emit('fest', festState([ENTRY]))
    ws.pendingCommands.mockReturnValue([record('old')])
    ws.connectionHandlers.forEach(h => h({ connected: true, queueLength: 1 }))
    expect(total(screen)).toBe('5')
    ws.pendingCommands.mockReturnValue([])
    ws.rejectionHandlers.forEach(h => h({ module: 'fest', action: 'RecordEntry', error: STALE, id: 'cmd-old', payload: record('old').payload }))
    expect(toastMessages(screen)).toEqual(["Saisie d'avant la réinitialisation, ignorée."])
    expect(total(screen)).toBe('3')
  })

  it('says it once for a burst of refused entries (one flush), and again once that toast is gone', () => {
    const { screen, ws } = mount()
    ws.emit('fest', festState())
    for (let i = 0; i < 10; i++) {
      ws.rejectionHandlers.forEach(h => h({ module: 'fest', action: 'RecordEntry', error: STALE, id: `cmd-${i}`, payload: record(`e${i}`).payload }))
    }
    const toast = screen.toast as ReturnType<typeof vi.fn>
    expect(toast).toHaveBeenCalledTimes(1)
    ;(toast.mock.calls[0][0] as { onClose: (r: string) => void }).onClose('timeout')
    ws.rejectionHandlers.forEach(h => h({ module: 'fest', action: 'RecordEntry', error: STALE, id: 'cmd-x', payload: record('x').payload }))
    expect(toast).toHaveBeenCalledTimes(2)
  })

  it('a late refusal waits for the counter\'s « Annuler » toasts: undo kept, pending deletion not sent', () => {
    const { screen, ws } = mount()
    const toaster = document.createElement('ds-toaster')
    document.body.append(toaster)
    screen.toast = o => toaster.show(o)
    ws.emit('fest', festState([ENTRY]))
    const region = toaster.querySelector('.ds-toaster__region')!
    const refuse = (id: string) =>
      ws.rejectionHandlers.forEach(h => h({ module: 'fest', action: 'RecordEntry', error: STALE, id: `cmd-${id}`, payload: record(id).payload }))

    const remove = [...screen.entryCounter.querySelectorAll<HTMLButtonElement>('ul.ds-list button')].find(b => b.textContent === 'Supprimer')!
    remove.click()
    refuse('old')
    expect(region.textContent).toContain('Saisie supprimée')
    expect(ws.send).not.toHaveBeenCalledWith('fest', 'DeleteEntry', expect.anything())
    region.querySelector<HTMLButtonElement>('.ds-toast__action')!.click()
    expect(ws.send).not.toHaveBeenCalledWith('fest', 'DeleteEntry', expect.anything())
    expect(total(screen)).toBe('3')
    expect(region.textContent).toContain("Saisie d'avant la réinitialisation, ignorée.")

    validate(screen).click()
    refuse('older')
    expect(region.textContent).toContain('Entrée enregistrée : 1 pers.')
    const recorded = ws.send.mock.calls.find(c => c[1] === 'RecordEntry')![2] as { entryId: string }
    region.querySelector<HTMLButtonElement>('.ds-toast__action')!.click()
    expect(ws.send).toHaveBeenCalledWith('fest', 'DeleteEntry', { entryId: recorded.entryId })
  })

  it('stays silent on an entry already recorded, and leaves corrections and deletions to the counter', () => {
    const { screen, ws } = mount()
    ws.emit('fest', festState())
    ws.rejectionHandlers.forEach(h => h({ module: 'fest', action: 'RecordEntry', error: 'Entry already exists: e1', payload: record('e1').payload }))
    ws.rejectionHandlers.forEach(h => h({ module: 'fest', action: 'CorrectEntry', error: 'Entry not found: e1', payload: { entryId: 'e1' } }))
    ws.rejectionHandlers.forEach(h => h({ module: 'fest', action: 'DeleteEntry', error: 'Entry not found: e1', payload: { entryId: 'e1' } }))
    expect(screen.toast).not.toHaveBeenCalled()
  })
})

describe('wireFest › connection lost while the offline queue is replayed (real WsClient)', () => {
  const NOE = { id: 'r-noe', personName: 'Noé' }
  const LEA = { id: 'r-lea', personName: 'Léa' }
  const state = {
    activities: [{ id: 'a1', name: 'Tournoi', location: null, slots: [
      { id: 's1', day: '2026-07-04', startTime: '15:00', endTime: '17:00', max: 10, registrations: [NOE, LEA] },
    ] }],
    entries: [],
  }
  const byLabel = (root: ParentNode, label: string) =>
    [...root.querySelectorAll<HTMLButtonElement>('button')].find(b => b.getAttribute('aria-label') === label)!
  const toasts = (screen: FestScreen) => (screen.toast as ReturnType<typeof vi.fn>).mock.calls.map(c => (c[0] as { message: string }).message)

  beforeEach(() => {
    vi.stubGlobal('WebSocket', FakeSocket)
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('an entry recorded while the page connects is not a lost connection; a failed connection is', async () => {
    const { client, reconnect } = fakeConnection()
    const { screen } = mount(client as unknown as FakeWs)
    ;[...screen.entryCounter.querySelectorAll('button')].find(b => b.textContent?.startsWith("Valider l'entrée"))!.click()
    expect(screen.entryCounter.textContent).toContain('à envoyer')
    expect(screen.connectionLost).toBe(false)
    FakeSocket.last().drop()
    expect(screen.connectionLost).toBe(true)
    await reconnect()
    expect(screen.connectionLost).toBe(false)
  })

  /** Léa's « Corriger » and Noé's « Désinscrire » made offline (a corrected row is locked until sent); the network comes back, then drops in the middle of the replay. */
  async function offlineThenDropMidReplay() {
    const { client, identify, reconnect } = fakeConnection()
    const { screen } = mount(client as unknown as FakeWs)
    const ws = await identify()
    ws.receive({ type: 'state', module: 'crew', data: { editionDays: ['2026-07-04'] } })
    ws.receive({ type: 'state', module: 'fest', data: state })
    ws.drop()
    await vi.advanceTimersByTimeAsync(0)

    byLabel(screen, 'Corriger Léa').click()
    screen.querySelector<HTMLInputElement>('form input')!.value = 'Léane'
    ;[...screen.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Enregistrer')!.click()
    byLabel(screen, 'Désinscrire Noé').click()
    ;(screen.toast as ReturnType<typeof vi.fn>).mockClear()

    const ws2 = await reconnect()
    expect(ws2.commands().map(c => c.action)).toEqual(['UpdateRegistration'])
    ws2.drop()
    await vi.advanceTimersByTimeAsync(0)
    return { screen, reconnect }
  }

  it('« Corriger » and « Désinscrire » show no refusal for the drop, nor once the commands pass after reconnection', async () => {
    const { screen, reconnect } = await offlineThenDropMidReplay()
    expect(toasts(screen)).toEqual([])

    const ws3 = await reconnect()
    ws3.receive({ id: ws3.commands()[0].id, ok: true })
    await vi.advanceTimersByTimeAsync(0)
    ws3.receive({ id: ws3.commands()[1].id, ok: true })
    await vi.advanceTimersByTimeAsync(0)
    expect(ws3.commands().map(c => c.action)).toEqual(['UpdateRegistration', 'CancelRegistration'])
    expect(toasts(screen)).toEqual([])
  })

  it('a real refusal of the replayed « Désinscrire » is still told', async () => {
    const { screen, reconnect } = await offlineThenDropMidReplay()
    const ws3 = await reconnect()
    ws3.receive({ id: ws3.commands()[0].id, ok: true })
    await vi.advanceTimersByTimeAsync(0)
    ws3.receive({ id: ws3.commands()[1].id, ok: false, error: 'Registration not found: r-noe' })
    await vi.advanceTimersByTimeAsync(0)
    expect(toasts(screen)).toEqual(["Noé non désinscrit·e : cet élément n'existe plus."])
  })

  it('a « Désinscrire » refused live is told once (by its promise), not again by the refusal report', async () => {
    const { client, identify } = fakeConnection()
    const { screen } = mount(client as unknown as FakeWs)
    const ws = await identify()
    ws.receive({ type: 'state', module: 'crew', data: { editionDays: ['2026-07-04'] } })
    ws.receive({ type: 'state', module: 'fest', data: state })
    byLabel(screen, 'Désinscrire Noé').click()
    ;(screen.toast as ReturnType<typeof vi.fn>).mockClear()
    const [cancel] = ws.commands()
    ws.receive({ id: cancel.id, ok: false, error: 'Registration not found: r-noe' })
    await vi.advanceTimersByTimeAsync(0)
    expect(toasts(screen)).toEqual(["Noé non désinscrit·e : cet élément n'existe plus."])
  })
})
