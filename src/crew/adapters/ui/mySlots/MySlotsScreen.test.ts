import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import type { CrewView } from '../../../application/planning/CrewView'
import { fixtureMySlots } from '../../../application/mySlots/fixtureMySlots'
import { MySlotsScreen } from './MySlotsScreen'
import './MySlotsScreen'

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
const buttons = (root: Element) => [...root.querySelectorAll('button')]

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  document.body.replaceChildren()
})

describe('MySlotsScreen', () => {
  it('greets with the first name and shows the edition', () => {
    const screen = mount()
    expect(screen.querySelector('h2')!.textContent).toBe('Bonjour Léa')
    expect(screen.textContent).toContain('Édition')
  })

  it('shows the next slot card with label, window, location and colleagues', () => {
    const card = mount().querySelector('.ds-card')!
    expect(card.querySelector('h3')!.textContent).toBe('Dans 20 min')
    expect(card.textContent).toContain('Bar · 18:00–20:00')
    expect(card.textContent).toContain('Grande tente')
    expect(card.textContent).toContain('Avec Inès, Tom')
    expect(texts(buttons(card))).toEqual(['Changer', 'Me retirer'])
  })

  it('says « Seul·e sur ce créneau » and omits an empty location', () => {
    const view: CrewView = { ...fixtureMySlots, schedule: { ...fixtureMySlots.schedule!, assignments: fixtureMySlots.schedule!.assignments.filter(a => a.slotId !== 'bar-sam' || a.volunteerId === 'lea') } }
    const card = mount(view, () => new Date(2026, 6, 4, 13, 0)).querySelector('.ds-card')!
    expect(card.textContent).toContain('Accueil · 14:00–16:00')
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
    const headings = texts(screen.querySelectorAll('.my-slots__day'))
    expect(headings).toEqual(['Samedi 4 juillet', 'Dimanche 5 juillet'])
    const rows = [...screen.querySelectorAll('.ds-list__item[data-slot-id]')].map(r => [
      r.querySelector('.ds-list__title')?.textContent, r.querySelector('.ds-list__meta')?.textContent ?? null,
    ])
    expect(rows).toEqual([
      ['Accueil · 14:00–16:00', null], ['Bar · 18:00–20:00', 'Grande tente'], ['Bar · 12:00–14:00', 'Grande tente'],
    ])
  })

  it('dims a past row and names it « (passé) »', () => {
    const screen = mount()
    const accueil = screen.querySelector<HTMLElement>('[data-slot-id="accueil-sam"]')!
    expect(accueil.classList.contains('ds-list__item--past')).toBe(true)
    expect(accueil.getAttribute('aria-label')!.endsWith('(passé)')).toBe(true)
    const bar = screen.querySelector<HTMLElement>('[data-slot-id="bar-sam"]')!
    expect(bar.classList.contains('ds-list__item--past')).toBe(false)
  })

  it('updates the relative label after a minute with the injected clock', () => {
    let now = NOON
    const screen = mount(fixtureMySlots, () => now)
    now = new Date(2026, 6, 4, 18, 5)
    vi.advanceTimersByTime(60_000)
    expect(screen.querySelector('.ds-card h3')!.textContent).toBe('En cours · jusqu\'à 20:00')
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
    screen.online = true
    expect((document.activeElement as HTMLElement).dataset.action).toBe('open-slots')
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

  it('shows the offline notice and disables every action button when offline', () => {
    const screen = mount(withOpenSlot, () => NOON, false)
    expect(screen.querySelector('.ds-notice--warning')!.textContent).toContain('Hors ligne : reconnecte-toi pour modifier tes créneaux')
    const all = buttons(screen)
    expect(texts(all)).toEqual(['Changer', 'Me retirer', 'Créneaux à pourvoir (1)', 'Modifier'])
    expect(all.every(b => b.disabled)).toBe(true)
    screen.online = true
    expect(screen.querySelector('.ds-notice--warning')).toBeNull()
    expect(buttons(screen).every(b => !b.disabled)).toBe(true)
  })

  it('has no relative label and nothing dimmed without festival days', () => {
    const screen = mount({ ...fixtureMySlots, editionDays: [] })
    expect(screen.querySelector('.ds-card h3')).toBeNull()
    expect(screen.querySelector('.ds-card')!.textContent).toContain('Accueil · 14:00–16:00')
    expect(screen.querySelector('.ds-list__item--past')).toBeNull()
    expect(texts(screen.querySelectorAll('.my-slots__day'))).toEqual(['Samedi', 'Dimanche'])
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
})
