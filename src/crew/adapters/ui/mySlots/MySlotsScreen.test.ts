import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import type { CrewView } from '../../../application/planning/CrewView'
import { fixtureMySlots } from '../../../application/mySlots/fixtureMySlots'
import { MySlotsScreen } from './MySlotsScreen'
import './MySlotsScreen'
import { names } from '../testSupport'

const NOON = new Date(2026, 6, 4, 17, 40) // samedi 4 juillet, 17:40: Accueil is over, Bar in 20 min

function mount(view: CrewView = fixtureMySlots, now: () => Date = () => NOON, online = true) {
  const screen = document.createElement('my-slots-screen') as MySlotsScreen
  screen.accountId = 'u-lea'
  screen.userName = 'Léa Martin'
  screen.online = online
  screen.now = now
  screen.view = view
  const main = document.createElement('main')
  main.append(screen)
  document.body.append(main)
  return screen
}

/** The fixture plus an empty « Cuisine » slot (min 2): one open slot for Léa. */
const withOpenSlot: CrewView = {
  ...fixtureMySlots,
  posts: [...fixtureMySlots.posts, {
    id: 'cuisine', name: 'Cuisine', minVolunteers: 2, location: '',
    slots: [{ id: 'cuisine-dim', postId: 'cuisine', window: { day: 'dimanche', startTime: '16:00', endTime: '18:00' } }],
  }],
}

const texts = (nodes: Iterable<Element>) => [...nodes].map(n => n.textContent?.replace(/\s+/g, ' ').trim())
const dayTitles = (screen: Element) => texts(screen.querySelectorAll('.ds-section > h3'))
const buttons = (root: Element) => [...root.querySelectorAll('button')]
/** Unavailable buttons stay focusable (aria-disabled + click guard), so keyboard focus survives busy and offline. */
const unavailable = (b: HTMLButtonElement) => b.getAttribute('aria-disabled') === 'true'

beforeAll(() => {
  // jsdom has no showModal: same minimal stand-in as DsDrawer.test.ts.
  const proto = HTMLDialogElement.prototype
  if (!proto.showModal) proto.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  if (!proto.close) {
    proto.close = function (this: HTMLDialogElement) {
      if (!this.hasAttribute('open')) return
      this.removeAttribute('open')
      queueMicrotask(() => this.dispatchEvent(new Event('close')))
    }
  }
})
beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  document.body.replaceChildren()
})

describe('MySlotsScreen', () => {
  it('is a column of named sections', () => {
    const screen = mount(withOpenSlot, () => NOON, false)
    const content = screen.firstElementChild!
    expect(content.className).toBe('ds-sections')
    // Not the host: the empty overlays container would open a gap.
    expect(screen.className).toBe('')
    const parts = [...content.children]
    const sections = parts.slice(0, -1)
    expect(sections.every(s => s.matches('section.ds-section'))).toBe(true)
    expect(names(screen, sections)).toEqual([['H2', 'Bonjour Léa'], ['H3', 'Samedi 4 juillet'], ['H3', 'Dimanche 5 juillet']])
    // Greeting: edition, message and next slot, 16 px apart.
    const [title, stack] = sections[0]!.children
    expect(title!.localName).toBe('h2')
    expect(stack!.className).toBe('ds-stack')
    expect([...stack!.children].map(c => c.className)).toEqual(['', 'ds-notice ds-notice--warning', 'ds-card'])
    expect(sections.slice(1).map(s => [...s.children].map(c => c.localName))).toEqual([['h3', 'ul'], ['h3', 'ul']])
    const last = parts.at(-1)!
    expect(last.className).toBe('ds-stack')
    expect([...last.children].map(c => c.localName)).toEqual(['button', 'ul'])
    expect(texts(last.querySelectorAll('button'))).toEqual(['Créneaux à pourvoir (1)', 'Modifier'])
    expect(last.textContent).toContain('Ma présence')
  })

  it('has the greeting section only when the account has no link', () => {
    const screen = mount({ ...fixtureMySlots, accountLinks: [] })
    const parts = [...screen.firstElementChild!.children]
    expect(names(screen, parts)).toEqual([['H2', 'Bonjour Léa']])
    expect(parts[0]!.querySelector(':scope > .ds-stack > .ds-notice--info')).not.toBeNull()
  })

  it('greets with the first name and shows the edition', () => {
    const screen = mount()
    expect(screen.querySelector('h2')!.textContent).toBe('Bonjour Léa')
    expect(screen.textContent).toContain('Édition')
  })

  it('shows the next slot card with label, window, location and colleagues', () => {
    const card = mount().querySelector('.ds-card')!
    expect(card.querySelector('h3')!.textContent).toBe('Dans 20 min')
    expect(card.textContent).toContain('Bar 18:00–20:00')
    expect(card.textContent).toContain('Grande tente')
    expect(card.textContent).toContain('Avec Inès, Tom')
    expect(texts(buttons(card))).toEqual(['Changer', 'Me retirer'])
  })

  it('says « Seul·e sur ce créneau » and omits an empty location', () => {
    const view: CrewView = { ...fixtureMySlots, schedule: { ...fixtureMySlots.schedule!, assignments: fixtureMySlots.schedule!.assignments.filter(a => a.slotId !== 'bar-sam' || a.volunteerId === 'lea') } }
    const card = mount(view, () => new Date(2026, 6, 4, 13, 0)).querySelector('.ds-card')!
    expect(card.textContent).toContain('Accueil 14:00–16:00')
    expect(card.textContent).toContain('Seul·e sur ce créneau')
    expect(card.querySelectorAll('.ds-card__meta')).toHaveLength(1)
  })

  it('says « Plus de créneau prévu » when nothing is left', () => {
    const screen = mount(fixtureMySlots, () => new Date(2026, 6, 6, 9, 0))
    expect(screen.querySelector('.ds-card')!.textContent).toContain('Plus de créneau prévu')
    expect(buttons(screen.querySelector('.ds-card')!)).toHaveLength(0)
  })

  it('lists one h3 per day with the date, and one row per slot with its location as meta', () => {
    const screen = mount()
    const headings = dayTitles(screen)
    expect(headings).toEqual(['Samedi 4 juillet', 'Dimanche 5 juillet'])
    const rows = [...screen.querySelectorAll('.ds-list__item[data-slot-id]')].map(r => [
      r.querySelector('.ds-list__title')?.textContent, r.querySelector('.ds-list__meta')?.textContent ?? null,
    ])
    expect(rows).toEqual([
      ['Accueil 14:00–16:00', 'Terminé'], ['Bar 18:00–20:00', 'Grande tente'], ['Bar 12:00–14:00', 'Grande tente'],
    ])
  })

  it('tells the post and its hours apart by the gap, in the card and in the rows', () => {
    const screen = mount()
    const facts = (selector: string) => texts(screen.querySelectorAll(`${selector} > *`))
    expect(facts('.ds-card .ds-card__text.ds-parts')).toEqual(['Bar', '18:00–20:00'])
    expect(facts('[data-slot-id="accueil-sam"] .ds-list__title.ds-parts')).toEqual(['Accueil', '14:00–16:00'])
  })

  it('dims a past row and names it « (passé) »', () => {
    const screen = mount()
    const accueil = screen.querySelector<HTMLElement>('[data-slot-id="accueil-sam"]')!
    expect(accueil.classList.contains('ds-list__item--past')).toBe(true)
    expect(accueil.getAttribute('aria-label')!.endsWith('(passé)')).toBe(true)
    const bar = screen.querySelector<HTMLElement>('[data-slot-id="bar-sam"]')!
    expect(bar.classList.contains('ds-list__item--past')).toBe(false)
  })

  it('says « Terminé » in visible text on a past row, not by colour alone', () => {
    const screen = mount({ ...fixtureMySlots, posts: fixtureMySlots.posts.map(p => p.id === 'accueil' ? { ...p, location: 'Entrée' } : p) })
    const metas = (id: string) => texts(screen.querySelector(`.ds-list__item[data-slot-id="${id}"]`)!.querySelectorAll('.ds-list__meta'))
    expect(metas('accueil-sam')).toEqual(['Entrée', 'Terminé'])
    expect(metas('bar-sam')).toEqual(['Grande tente'])
  })

  it('updates the relative label after a minute with the injected clock', () => {
    let now = NOON
    const screen = mount(fixtureMySlots, () => now)
    now = new Date(2026, 6, 4, 18, 5)
    vi.advanceTimersByTime(60_000)
    expect(screen.querySelector('.ds-card h3')!.textContent).toBe('En cours, jusqu\'à 20:00')
  })

  it('keeps keyboard focus on the same button across a refresh tick', () => {
    const screen = mount()
    const before = screen.querySelector<HTMLButtonElement>('button[data-action="leave"]')!
    before.focus()
    expect(document.activeElement).toBe(before)
    vi.advanceTimersByTime(60_000)
    const active = document.activeElement as HTMLElement
    expect(active.dataset.action).toBe('leave')
    expect(active.dataset.slotId).toBe(before.dataset.slotId)
    expect(screen.contains(active)).toBe(true)
  })

  it('keeps focus on the open-slots button when the online state changes', () => {
    const screen = mount()
    screen.querySelector<HTMLButtonElement>('button[data-action="open-slots"]')!.focus()
    screen.online = false
    expect((document.activeElement as HTMLElement).dataset.action).toBe('open-slots')
    screen.online = true
    expect((document.activeElement as HTMLElement).dataset.action).toBe('open-slots')
  })

  it('keeps focus on Changer and Me retirer when going offline', () => {
    const screen = mount()
    for (const action of ['change', 'leave']) {
      screen.online = true
      screen.querySelector<HTMLButtonElement>(`.ds-card button[data-action="${action}"]`)!.focus()
      screen.online = false
      const active = document.activeElement as HTMLButtonElement
      expect(active.dataset.action).toBe(action)
      expect(screen.contains(active)).toBe(true)
      expect(unavailable(active)).toBe(true)
    }
  })

  it('an unavailable button does nothing when clicked', () => {
    const screen = mount(fixtureMySlots, () => NOON, false)
    const sent: string[] = []
    screen.send = action => { sent.push(action); return Promise.resolve({}) }
    screen.querySelector<HTMLButtonElement>('.ds-card button[data-action="leave"]')!.click()
    screen.querySelector<HTMLButtonElement>('.ds-card button[data-action="change"]')!.click()
    screen.querySelector<HTMLButtonElement>('button[data-action="open-slots"]')!.click()
    expect(sent).toEqual([])
    expect(screen.querySelector('ds-drawer')).toBeNull()
  })

  it('moves focus to the heading when the focused button disappears', () => {
    const screen = mount()
    screen.querySelector<HTMLButtonElement>('button[aria-label="Me retirer de Bar dimanche 12:00–14:00"]')!.focus()
    screen.view = { ...fixtureMySlots, schedule: { ...fixtureMySlots.schedule!, assignments: fixtureMySlots.schedule!.assignments.filter(a => a.slotId !== 'bar-dim') } }
    expect(document.activeElement).toBe(screen.querySelector('h2'))
  })

  it('removes the timer when detached', () => {
    const screen = mount()
    expect(vi.getTimerCount()).toBe(1)
    screen.remove()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('replaces everything with the info notice when the account has no link', () => {
    const screen = mount()
    screen.view = { ...fixtureMySlots, accountLinks: [] }
    const notice = screen.querySelector('.ds-notice.ds-notice--info')!
    expect(notice.textContent).toContain("Ton compte n'est pas encore relié à un bénévole")
    expect(notice.textContent).toContain('Un·e responsable doit le relier depuis la page Admin.')
    expect(screen.querySelector('.ds-card, .ds-list, button')).toBeNull()
  })

  it('names the notices by their title (design-system Message contract)', () => {
    for (const screen of [mount({ ...fixtureMySlots, accountLinks: [] }), mount(fixtureMySlots, () => NOON, false)]) {
      const notice = screen.querySelector<HTMLElement>('.ds-notice')!
      const title = notice.querySelector<HTMLElement>('.ds-notice__title')!
      expect(title.id).not.toBe('')
      expect(notice.getAttribute('aria-labelledby')).toBe(title.id)
    }
    const offline = document.querySelectorAll('my-slots-screen')[1]!.querySelector('.ds-notice--warning')!
    expect(offline.querySelector('.ds-notice__title')!.textContent).toBe('Hors ligne')
    expect(offline.querySelector('.ds-notice__body')!.textContent).toBe('Hors ligne : reconnecte-toi pour modifier tes créneaux')
  })

  it('moves focus to the unlinked notice title when the link disappears mid-session, not on first render', () => {
    const first = mount({ ...fixtureMySlots, accountLinks: [] })
    expect(first.contains(document.activeElement)).toBe(false)
    document.body.replaceChildren()
    const screen = mount()
    screen.querySelector<HTMLButtonElement>('button[data-action="open-slots"]')!.focus()
    screen.view = { ...fixtureMySlots, accountLinks: [] }
    const title = screen.querySelector<HTMLElement>('.ds-notice__title')!
    expect(title.tabIndex).toBe(-1)
    expect(document.activeElement).toBe(title)
  })

  it('does not move focus to the offline notice when the connection drops', () => {
    const screen = mount()
    const open = screen.querySelector<HTMLButtonElement>('button[data-action="open-slots"]')!
    open.focus()
    screen.online = false
    expect((document.activeElement as HTMLElement).dataset.action).toBe('open-slots')
  })

  it('shows the offline notice and disables every action button when offline', () => {
    const screen = mount(withOpenSlot, () => NOON, false)
    expect(screen.querySelector('.ds-notice--warning')!.textContent).toContain('Hors ligne : reconnecte-toi pour modifier tes créneaux')
    const all = buttons(screen)
    expect(texts(all)).toEqual(['Changer', 'Me retirer', 'Me retirer', 'Me retirer', 'Créneaux à pourvoir (1)', 'Modifier'])
    const presence = all.find(b => b.dataset.action === 'edit-presence')!
    expect(all.filter(b => b !== presence).every(unavailable)).toBe(true)
    expect(unavailable(presence)).toBe(false)
    expect(all.some(b => b.disabled)).toBe(false)
    screen.online = true
    expect(screen.querySelector('.ds-notice--warning')).toBeNull()
    expect(buttons(screen).some(unavailable)).toBe(false)
  })

  it('has no relative label and nothing dimmed without festival days', () => {
    const screen = mount({ ...fixtureMySlots, editionDays: [] })
    expect(screen.querySelector('.ds-card h3')).toBeNull()
    expect(screen.querySelector('.ds-card')!.textContent).toContain('Accueil 14:00–16:00')
    expect(screen.querySelector('.ds-list__item--past')).toBeNull()
    expect(dayTitles(screen)).toEqual(['Samedi', 'Dimanche'])
  })

  it('says so when there is no slot at all', () => {
    const view: CrewView = { ...fixtureMySlots, schedule: { ...fixtureMySlots.schedule!, assignments: [] } }
    expect(mount(view).textContent).toContain("Tu n'as pas encore de créneau.")
  })

  it('shows the open slots count and the presence summary', () => {
    const screen = mount(withOpenSlot)
    expect(texts(buttons(screen))).toContain('Créneaux à pourvoir (1)')
    const row = [...screen.querySelectorAll('.ds-list__item')].find(i => i.textContent?.includes('Ma présence'))!
    expect(row.textContent).toContain('Tous les jours')
    expect(texts(buttons(screen))).toContain('Modifier')
  })

  it('has no axe violation and no style attribute', async () => {
    vi.useRealTimers()
    const makers = [() => mount(), () => mount(fixtureMySlots, () => NOON, false), () => mount({ ...fixtureMySlots, accountLinks: [] })]
    for (const make of makers) {
      document.body.replaceChildren()
      const screen = make()
      const results = await axe.run(screen.parentElement!)
      expect(results.violations.map(v => v.id)).toEqual([])
      expect(screen.querySelector('[style]')).toBeNull()
    }
  })

  describe('actions', () => {
    type Sent = [string, unknown]
    function wire(screen: MySlotsScreen, reply: (action: string) => Promise<unknown> = () => Promise.resolve({})) {
      const sent: Sent[] = []
      const toasts: Array<[string, { label: string; run: () => void } | undefined]> = []
      screen.send = (action, payload) => { sent.push([action, payload]); return reply(action) }
      screen.notify = (message, action) => { toasts.push([message, action]) }
      const presences: unknown[] = []
      screen.sendPresence = (payload) => { presences.push(payload); return Promise.resolve({}) }
      return { sent, toasts, presences }
    }
    const flush = () => vi.advanceTimersByTimeAsync(0)
    const byLabel = (root: Element, label: string) => root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!
    const drawer = (screen: Element, tag: string) => screen.querySelector(tag)!.closest('ds-drawer') as HTMLElement & { body: HTMLElement }

    it('Me retirer sends LeaveSlot at once, then offers Annuler which sends TakeSlot', async () => {
      const screen = mount()
      const { sent, toasts } = wire(screen)
      byLabel(screen, 'Me retirer de Bar samedi 18:00–20:00').click()
      await flush()
      expect(sent).toEqual([['LeaveSlot', { slotId: 'bar-sam' }]])
      expect(toasts[0][0]).toBe('Tu as quitté Bar 18:00–20:00')
      expect(toasts[0][1]!.label).toBe('Annuler')
      toasts[0][1]!.run()
      await flush()
      expect(sent[1]).toEqual(['TakeSlot', { slotId: 'bar-sam' }])
    })

    it('every upcoming row has its own Me retirer, past rows none', () => {
      const screen = mount()
      expect(byLabel(screen, 'Me retirer de Bar dimanche 12:00–14:00')).not.toBeNull()
      expect(screen.querySelector('button[aria-label^="Me retirer de Accueil"]')).toBeNull()
    })

    it('a refused Annuler (slot-full) says the slot is now full', async () => {
      const screen = mount()
      const { toasts } = wire(screen, async action => { if (action === 'TakeSlot') throw new Error('slot-full') })
      byLabel(screen, 'Me retirer de Bar samedi 18:00–20:00').click()
      await flush()
      toasts[0][1]!.run()
      await flush()
      expect(toasts[1][0]).toBe('Ce créneau est maintenant complet.')
    })

    it('connection-lost reads as a check-your-slots message', async () => {
      const screen = mount()
      const { toasts } = wire(screen, () => Promise.reject(new Error('connection-lost')))
      byLabel(screen, 'Me retirer de Bar samedi 18:00–20:00').click()
      await flush()
      expect(toasts).toEqual([['Connexion perdue : vérifie tes créneaux une fois reconnecté·e.', undefined]])
    })

    it('a double click sends once and the button is disabled meanwhile', async () => {
      const screen = mount()
      let release: () => void = () => {}
      const { sent } = wire(screen, () => new Promise(r => { release = () => r({}) }))
      const b = byLabel(screen, 'Me retirer de Bar samedi 18:00–20:00')
      b.click()
      b.click()
      expect(sent).toHaveLength(1)
      expect(unavailable(byLabel(screen, 'Me retirer de Bar samedi 18:00–20:00'))).toBe(true)
      release()
      await flush()
      expect(unavailable(byLabel(screen, 'Me retirer de Bar samedi 18:00–20:00'))).toBe(false)
    })

    it('keyboard focus stays on Me retirer while sending and after a failure', async () => {
      const screen = mount()
      let fail: () => void = () => {}
      wire(screen, () => new Promise((_, reject) => { fail = () => reject(new Error('slot-full')) }))
      const label = 'Me retirer de Bar samedi 18:00–20:00'
      byLabel(screen, label).focus()
      byLabel(screen, label).click()
      expect(document.activeElement).toBe(byLabel(screen, label))
      fail()
      await flush()
      expect(document.activeElement).toBe(byLabel(screen, label))
      expect(unavailable(byLabel(screen, label))).toBe(false)
    })

    it('Changer lists the candidates, Je prends celui-ci sends MoveToSlot and closes', async () => {
      const view: CrewView = structuredClone(withOpenSlot)
      view.posts[2].slots[0].window = { day: 'samedi', startTime: '19:00', endTime: '21:00' }
      view.posts[2].slots[0].id = 'cuisine-sam'
      view.posts[2].minVolunteers = 3
      view.posts.push({ id: 'accueil2', name: 'Accueil', minVolunteers: 2, location: '', slots: [{ id: 'acc-sam', postId: 'accueil2', window: { day: 'samedi', startTime: '19:00', endTime: '21:00' } }] })
      const screen = mount(view)
      const { sent, toasts } = wire(screen)
      screen.querySelector<HTMLButtonElement>('.ds-card button[data-action="change"]')!.click()
      const d = drawer(screen, 'change-slot-drawer')
      expect(d.getAttribute('heading')).toBe('Changer : Bar 18:00–20:00')
      const rows = texts(d.querySelectorAll('li .ds-list__item'))
      expect(rows[0]).toContain('Samedi Cuisine 19:00–21:00')
      expect(rows[0]).toContain('il manque 3')
      d.querySelector<HTMLButtonElement>('button[data-key="move:acc-sam"]')!.click()
      await flush()
      expect(sent).toEqual([['MoveToSlot', { fromSlotId: 'bar-sam', toSlotId: 'acc-sam' }]])
      expect(toasts[0][0]).toBe('Tu es maintenant sur Accueil 19:00–21:00')
      expect((d.querySelector('dialog') as HTMLDialogElement).open).toBe(false)
    })

    it('focus returns to the current Changer button when the change drawer closes after a pick', async () => {
      const view: CrewView = structuredClone(withOpenSlot)
      view.posts.push({ id: 'accueil2', name: 'Accueil', minVolunteers: 2, location: '', slots: [{ id: 'acc-sam', postId: 'accueil2', window: { day: 'samedi', startTime: '19:00', endTime: '21:00' } }] })
      const screen = mount(view)
      wire(screen)
      const opener = screen.querySelector<HTMLButtonElement>('.ds-card button[data-action="change"]')!
      opener.focus()
      opener.click()
      const pick = drawer(screen, 'change-slot-drawer').querySelector<HTMLButtonElement>('button[data-key="move:acc-sam"]')!
      pick.focus() // a real browser moves focus into the modal drawer
      pick.click()
      await flush()
      const current = screen.querySelector<HTMLButtonElement>('.ds-card button[data-action="change"]')!
      expect(current).not.toBe(opener)
      expect(document.activeElement).toBe(current)
    })

    it('focus returns to Créneaux à pourvoir and Modifier when their drawers close', () => {
      const screen = mount(withOpenSlot)
      for (const [action, tag] of [['open-slots', 'open-slots-drawer'], ['edit-presence', 'presence-editor']]) {
        screen.querySelector<HTMLButtonElement>(`button[data-action="${action}"]`)!.click()
        screen.view = structuredClone(withOpenSlot) // rebuilds the opener
        ;(screen.querySelector(tag)!.closest('ds-drawer') as HTMLElement & { close(): void }).close()
        expect((document.activeElement as HTMLElement).dataset.action).toBe(action)
      }
    })

    it('Changer with no candidate says so', () => {
      const screen = mount()
      screen.querySelector<HTMLButtonElement>('.ds-card button[data-action="change"]')!.click()
      expect(drawer(screen, 'change-slot-drawer').textContent).toContain('Aucun créneau à pourvoir sans chevauchement pour l\'instant')
    })

    it('Créneaux à pourvoir lists open slots by day and Je prends sends TakeSlot', async () => {
      const screen = mount(withOpenSlot)
      const { sent, toasts } = wire(screen)
      screen.querySelector<HTMLButtonElement>('button[data-action="open-slots"]')!.click()
      const d = drawer(screen, 'open-slots-drawer')
      expect(d.getAttribute('heading')).toBe('Créneaux à pourvoir')
      expect(texts(d.querySelectorAll('h3'))).toEqual(['Dimanche'])
      byLabel(d, 'Je prends Cuisine dimanche 16:00–18:00').click()
      await flush()
      expect(sent).toEqual([['TakeSlot', { slotId: 'cuisine-dim' }]])
      expect(toasts[0][0]).toBe('Tu es sur Cuisine 16:00–18:00')
    })

    it('Créneaux à pourvoir says when everything is full', () => {
      const screen = mount()
      screen.querySelector<HTMLButtonElement>('button[data-action="open-slots"]')!.click()
      expect(drawer(screen, 'open-slots-drawer').textContent).toContain('Tous les créneaux sont complets.')
    })

    it('drawer buttons are disabled offline', () => {
      const screen = mount(withOpenSlot)
      screen.querySelector<HTMLButtonElement>('button[data-action="open-slots"]')!.click()
      screen.online = false
      expect(unavailable(byLabel(drawer(screen, 'open-slots-drawer'), 'Je prends Cuisine dimanche 16:00–18:00'))).toBe(true)
    })

    it('focus stays on Je prends across a new view, an online toggle and a ticker render', () => {
      const screen = mount(withOpenSlot)
      wire(screen)
      screen.querySelector<HTMLButtonElement>('button[data-action="open-slots"]')!.click()
      const d = drawer(screen, 'open-slots-drawer')
      const label = 'Je prends Cuisine dimanche 16:00–18:00'
      byLabel(d, label).focus()
      screen.view = { ...withOpenSlot }
      expect(document.activeElement).toBe(byLabel(d, label))
      screen.online = false
      expect(document.activeElement).toBe(byLabel(d, label))
      screen.online = true
      vi.advanceTimersByTime(60_000)
      expect(document.activeElement).toBe(byLabel(d, label))
    })

    it('focus stays on Je prends celui-ci across a new view and an online toggle', () => {
      const view: CrewView = structuredClone(withOpenSlot)
      view.posts.push({ id: 'accueil2', name: 'Accueil', minVolunteers: 2, location: '', slots: [{ id: 'acc-sam', postId: 'accueil2', window: { day: 'samedi', startTime: '19:00', endTime: '21:00' } }] })
      const screen = mount(view)
      wire(screen)
      screen.querySelector<HTMLButtonElement>('.ds-card button[data-action="change"]')!.click()
      const d = drawer(screen, 'change-slot-drawer')
      const pick = () => d.querySelector<HTMLButtonElement>('button[data-key="move:acc-sam"]')!
      pick().focus()
      screen.view = structuredClone(view)
      expect(document.activeElement).toBe(pick())
      screen.online = false
      expect(document.activeElement).toBe(pick())
    })

    it('an open drawer survives a refresh tick', () => {
      const screen = mount(withOpenSlot)
      screen.querySelector<HTMLButtonElement>('button[data-action="open-slots"]')!.click()
      vi.advanceTimersByTime(60_000)
      expect((drawer(screen, 'open-slots-drawer').querySelector('dialog') as HTMLDialogElement).open).toBe(true)
    })

    it('Ma présence edits through sendPresence', () => {
      const screen = mount()
      const { presences } = wire(screen)
      screen.querySelector<HTMLButtonElement>('button[data-action="edit-presence"]')!.click()
      const d = drawer(screen, 'presence-editor')
      expect(d.getAttribute('heading')).toBe('Ma présence')
      const editor = d.querySelector('presence-editor') as HTMLElement & { onChange: (day: string, p: unknown) => void }
      editor.onChange('dimanche', { kind: 'range', from: '10:00', to: '18:00' })
      expect(presences).toEqual([{ volunteerId: 'lea', day: 'dimanche', presence: { kind: 'range', from: '10:00', to: '18:00' } }])
    })

    it('keeps the chosen presence while the command is queued and the connection flips (ws.send notifies at once)', () => {
      const screen = mount()
      wire(screen)
      // As in production: ws.send queues offline and notifies the connection state synchronously.
      screen.sendPresence = () => { screen.online = false; return Promise.resolve({}) }
      screen.querySelector<HTMLButtonElement>('button[data-action="edit-presence"]')!.click()
      const editor = drawer(screen, 'presence-editor').querySelector('presence-editor')!
      const absent = () => editor.querySelector<HTMLButtonElement>('[data-key="presence:dimanche:absent"]')!
      absent().click()
      expect(absent().getAttribute('aria-checked')).toBe('true')
      vi.advanceTimersByTime(60_000) // a ticker render is not a projected state either
      expect(absent().getAttribute('aria-checked')).toBe('true')
      screen.view = { ...fixtureMySlots, presences: { lea: { dimanche: { kind: 'absent' } } } }
      expect(absent().getAttribute('aria-checked')).toBe('true')
    })

    it('a new projected view still refills the presence editor', () => {
      const screen = mount()
      wire(screen)
      screen.querySelector<HTMLButtonElement>('button[data-action="edit-presence"]')!.click()
      const editor = drawer(screen, 'presence-editor').querySelector('presence-editor')!
      screen.view = { ...fixtureMySlots, presences: { lea: { samedi: { kind: 'absent' } } } }
      expect(editor.querySelector('[data-key="presence:samedi:absent"]')!.getAttribute('aria-checked')).toBe('true')
    })

    it('closes every open drawer when the account is unlinked', () => {
      const screen = mount(withOpenSlot)
      wire(screen)
      screen.querySelector<HTMLButtonElement>('.ds-card button[data-action="change"]')!.click()
      screen.querySelector<HTMLButtonElement>('button[data-action="edit-presence"]')!.click()
      screen.querySelector<HTMLButtonElement>('button[data-action="open-slots"]')!.click()
      screen.view = { ...withOpenSlot, accountLinks: [] }
      const open = [...screen.querySelectorAll('dialog')].filter(d => (d as HTMLDialogElement).open)
      expect(open).toHaveLength(0)
    })

    it('has no axe violation with all three drawers open', async () => {
      vi.useRealTimers()
      const screen = mount(withOpenSlot)
      screen.querySelector<HTMLButtonElement>('.ds-card button[data-action="change"]')!.click()
      screen.querySelector<HTMLButtonElement>('button[data-action="edit-presence"]')!.click()
      screen.querySelector<HTMLButtonElement>('button[data-action="open-slots"]')!.click()
      const results = await axe.run(screen.parentElement!)
      expect(results.violations.map(v => v.id)).toEqual([])
    })
  })
})
