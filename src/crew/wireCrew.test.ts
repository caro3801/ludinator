import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CrewPlanningScreen } from './adapters/ui/planning/CrewPlanningScreen'
import './adapters/ui/planning/CrewPlanningScreen'
import { wireCrew, type CrewWs } from './wireCrew'
import { WsClient } from '../client/WsClient'
import { FakeSocket, fakeConnection } from '../client/testing/fakeSocket'
import './adapters/ui/planning/VolunteerDrawer'
import type { VolunteerDrawer } from './adapters/ui/planning/VolunteerDrawer'
import { fixtureA } from './application/planning/fixtureA'

class FakeWs implements CrewWs {
  connected = true
  send = vi.fn().mockResolvedValue({})
  sendNow = vi.fn().mockResolvedValue({})
  handlers: Array<(i: { connected: boolean; queueLength: number }) => void> = []
  onConnectionChange(cb: (i: { connected: boolean; queueLength: number }) => void): void { this.handlers.push(cb) }
  onState = vi.fn()
  emit(connected: boolean): void { this.connected = connected; for (const h of this.handlers) h({ connected, queueLength: 0 }) }
}

function mount(role: 'admin' | 'staff', ws: FakeWs) {
  const screen = document.createElement('crew-planning-screen') as CrewPlanningScreen
  document.body.append(screen)
  wireCrew(screen, { user: { id: 'u-lea', name: 'Léa Martin', role }, ws })
  return screen
}

afterEach(() => { document.body.replaceChildren(); vi.unstubAllGlobals(); localStorage.clear() })

describe('wireCrew', () => {
  it('sends slot actions with sendNow and presence plus planning commands with send', async () => {
    const ws = new FakeWs()
    const screen = mount('staff', ws)
    await screen.mySlots.send('LeaveSlot', { slotId: 's' })
    expect(ws.sendNow).toHaveBeenCalledWith('crew', 'LeaveSlot', { slotId: 's' })
    expect(ws.send).not.toHaveBeenCalled()
    await screen.mySlots.sendPresence({ presences: [] })
    expect(ws.send).toHaveBeenCalledWith('crew', 'SetVolunteerPresence', { presences: [] })
    await screen.send('CreatePost', {})
    expect(ws.send).toHaveBeenCalledWith('crew', 'CreatePost', {})
  })

  it('hands the account to « Mes créneaux » and follows the connection, starting from its current state', () => {
    const ws = new FakeWs()
    ws.connected = false
    const screen = mount('staff', ws)
    expect(screen.mySlots.accountId).toBe('u-lea')
    expect(screen.mySlots.userName).toBe('Léa Martin')
    expect(screen.mySlots.online).toBe(false)
    ws.emit(true)
    expect(screen.mySlots.online).toBe(true)
    ws.emit(false)
    expect(screen.mySlots.online).toBe(false)
  })

  it('says the planning is offline only once the connection is reported lost, not while it is being made', () => {
    const ws = new FakeWs()
    ws.connected = false
    const screen = mount('admin', ws)
    expect(screen.textContent).toContain('Chargement…')
    expect(screen.textContent).not.toContain('Hors ligne')
    ws.emit(false)
    expect(screen.textContent).toContain("Hors ligne. Les données s'afficheront au retour de la connexion.")
    ws.emit(true)
    expect(screen.textContent).toContain('Chargement…')
  })

  it('projects crew states to the screen', () => {
    const ws = new FakeWs()
    const screen = mount('staff', ws)
    expect(ws.onState).toHaveBeenCalledWith('crew', expect.any(Function))
    const onCrewState = ws.onState.mock.calls.find(([module]) => module === 'crew')![1] as (data: unknown) => void
    // A raw projected state, as broadcast: posts without a location, no presences nor edition days.
    onCrewState({
      volunteers: [{ id: 'lea', name: 'Léa Martin' }],
      posts: [{ id: 'bar', name: 'Bar', minVolunteers: 2, slots: [] }],
      schedule: { assignments: [] },
      accountLinks: [{ accountId: 'u-lea', volunteerId: 'lea' }],
    })
    expect(screen.mySlots.view).toEqual(expect.objectContaining({
      accountLinks: [{ accountId: 'u-lea', volunteerId: 'lea' }],
      posts: [{ id: 'bar', name: 'Bar', minVolunteers: 2, location: '', slots: [] }],
      presences: {},
      editionDays: [],
    }))
    expect(screen.mySlots.querySelector('h2')!.textContent).toBe('Bonjour Léa')
    expect(screen.mySlots.textContent).toContain("Tu n'as pas encore de créneau.")
  })

  it('remembers the sort of the lists on the device', () => {
    localStorage.setItem('ludinator:crew:sort', JSON.stringify({ posts: 'todo', volunteers: 'conflicts' }))
    const screen = mount('admin', new FakeWs())
    const sort = screen.querySelector<HTMLElementTagNameMap['ds-menu']>('planning-filters-bar ds-menu')!
    expect(sort.value).toBe('todo')
    sort.querySelector('button')!.click()
    sort.querySelector<HTMLButtonElement>('[value="name"]')!.click()
    expect(JSON.parse(localStorage.getItem('ludinator:crew:sort')!)).toEqual({ posts: 'name', volunteers: 'conflicts' })
  })

  it('shows the staff « Mes créneaux » as soon as the user is set, before any state', () => {
    const ws = new FakeWs()
    const screen = mount('staff', ws)
    const crew = screen.querySelector('ds-segmented')!
    expect([...crew.querySelectorAll('button')].map(b => b.textContent?.trim())).toEqual(['Mes créneaux', 'Planning', 'Statistiques'])
    expect(crew.getAttribute('value')).toBe('mine')
    expect(screen.mySlots.isConnected).toBe(true)
    expect(screen.mySlots.closest('[hidden]')).toBeNull()
    expect(screen.querySelector('posts-view-list')!.closest('[hidden]')).not.toBeNull()
  })

  it('leaves the offline queue empty when an action is attempted without a connection', async () => {
    class DeadSocket { static OPEN = 1; readyState = 0; onopen = null; onclose = null; onerror = null; onmessage = null; send = vi.fn(); close = vi.fn() }
    vi.stubGlobal('WebSocket', DeadSocket)
    const real = new WsClient('ws://localhost:1/ws', { queueKey: 'ludinator:queue:u-lea' })
    const screen = mount('staff', real as unknown as FakeWs)
    await expect(screen.mySlots.send('LeaveSlot', { slotId: 's' })).rejects.toBeInstanceOf(Error)
    expect(JSON.parse(localStorage.getItem('ludinator:queue:u-lea') ?? '[]')).toEqual([])
    expect(screen.mySlots.online).toBe(false)
  })
})

describe('wireCrew › planning: connection lost while the offline queue is replayed (real WsClient)', () => {
  const toasts = (toast: ReturnType<typeof vi.fn>) => toast.mock.calls.map(c => (c[0] as { message: string }).message)

  /** The planning drawer sends like the wired screen does: `ws.send('crew', …)`, so through the offline queue. */
  function drawerOn(client: WsClient) {
    const drawer = document.createElement('volunteer-drawer') as VolunteerDrawer
    drawer.send = (action, payload) => client.send('crew', action, payload)
    const toast = vi.fn()
    drawer.toast = toast
    drawer.deletions = { request: vi.fn() } as unknown as VolunteerDrawer['deletions']
    drawer.view = fixtureA
    drawer.volunteerId = 'karim'
    document.body.append(drawer)
    return { drawer, toast }
  }

  it('« Retirer » made offline shows no « Action impossible. » when the replay is cut, then its « Annuler » toast once it passes', async () => {
    vi.stubGlobal('WebSocket', FakeSocket)
    vi.useFakeTimers()
    try {
      const { client, reconnect } = fakeConnection()
      const { drawer, toast } = drawerOn(client)
      drawer.querySelector<HTMLButtonElement>('[aria-label="Retirer samedi Cuisine 09:30–14:00"]')!.click()
      const ws = await reconnect()
      expect(ws.commands().map(c => c.action)).toEqual(['UnassignVolunteer'])
      ws.drop()
      await vi.advanceTimersByTimeAsync(0)
      expect(toasts(toast)).toEqual([])

      const ws2 = await reconnect()
      ws2.receive({ id: ws2.commands()[0].id, ok: true })
      await vi.advanceTimersByTimeAsync(0)
      expect(toasts(toast)).toEqual(['Karim retiré·e'])
    } finally {
      vi.useRealTimers()
    }
  })
})
