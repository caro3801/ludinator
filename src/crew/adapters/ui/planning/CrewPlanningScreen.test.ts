import { afterEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './CrewPlanningScreen'
import type { CrewPlanningScreen } from './CrewPlanningScreen'
import { fixtureA } from '../../../application/planning/fixtureA'
import type { CrewView } from '../../../application/planning/CrewView'

function mount(view: CrewView = fixtureA, readonly = false) {
  const screen = document.createElement('crew-planning-screen') as CrewPlanningScreen
  const send = vi.fn().mockResolvedValue({})
  screen.send = send
  screen.readonly = readonly
  screen.view = view
  const main = document.createElement('main')
  main.className = 'ds-page'
  main.append(screen)
  document.body.append(main)
  return { screen, send }
}

function button(root: ParentNode, label: string): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].find(b => b.textContent?.trim() === label)
  if (!found) throw new Error(`no button « ${label} »`)
  return found
}

function chip(root: ParentNode, label: string): HTMLButtonElement {
  const found = [...root.querySelectorAll<HTMLButtonElement>('.ds-chip')]
    .find(b => b.textContent?.trim() === label || b.getAttribute('aria-label') === label)
  if (!found) throw new Error(`no chip « ${label} »`)
  return found
}

function rowsText(root: ParentNode): string[] {
  return [...root.querySelectorAll('posts-view-list li')].map(li => li.textContent?.replace(/\s+/g, ' ').trim() ?? '')
}

afterEach(() => document.body.replaceChildren())

describe('CrewPlanningScreen', () => {
  it('has the Crew and Vue segmented controls with their labels', () => {
    const { screen } = mount()
    const [crew, vue] = [...screen.querySelectorAll('ds-segmented')]
    expect(crew!.getAttribute('label')).toBe('Crew')
    expect([...crew!.querySelectorAll('button')].map(b => [b.value, b.textContent])).toEqual([
      ['planning', 'Planning'], ['stats', 'Statistiques'],
    ])
    expect(vue!.getAttribute('label')).toBe('Vue')
    expect([...vue!.querySelectorAll('button')].map(b => [b.value, b.textContent])).toEqual([
      ['posts', 'Postes'], ['volunteers', 'Bénévoles'], ['deroule', 'Déroulé'],
    ])
  })

  it('has day chips with short text and full aria-label, and an À compléter chip', () => {
    const { screen } = mount()
    const days = [...screen.querySelectorAll<HTMLElement>('.ds-chips[aria-label="Jours"] .ds-chip')]
    expect(days.map(c => c.textContent?.trim())).toEqual(['Ven', 'Sam', 'Dim'])
    expect(days.map(c => c.getAttribute('aria-label'))).toEqual(['Vendredi', 'Samedi', 'Dimanche'])
    const todo = chip(screen, 'À compléter (5)')
    expect(todo.classList.contains('ds-chip--warning')).toBe(true)
    expect(todo.querySelector('ds-icon')!.getAttribute('name')).toBe('warning')
  })

  it('presses À compléter by default for an admin, not in read-only', () => {
    expect(chip(mount().screen, 'À compléter (5)').getAttribute('aria-pressed')).toBe('true')
    document.body.replaceChildren()
    const ro = mount(fixtureA, true).screen
    expect(chip(ro, 'À compléter (5)').getAttribute('aria-pressed')).toBe('false')
    expect([...ro.querySelectorAll('button')].map(b => b.textContent?.trim()))
      .not.toContain('+ Nouveau poste')
    expect(ro.querySelectorAll('[aria-label^="Affecter sur"]')).toHaveLength(0)
  })

  it('a day chip toggles aria-pressed with a check icon and filters the rows', () => {
    const { screen } = mount(fixtureA, true)
    const sam = chip(screen, 'Samedi')
    sam.click()
    expect(sam.getAttribute('aria-pressed')).toBe('true')
    expect(sam.querySelector('ds-icon[name="check"]')).not.toBeNull()
    const text = rowsText(screen).join('|')
    expect(text).toContain('18:00–20:00')
    expect(text).not.toContain('14:00–18:00')
    expect(text).not.toContain('10:00–12:00')
    sam.click()
    expect(sam.getAttribute('aria-pressed')).toBe('false')
    expect(sam.querySelector('ds-icon[name="check"]')).toBeNull()
  })

  it('updates the À compléter count with the day filter', () => {
    const { screen } = mount()
    chip(screen, 'Samedi').click()
    expect(chip(screen, 'À compléter (2)')).toBeTruthy()
  })

  it('searches by text without losing focus', () => {
    const { screen } = mount(fixtureA, true)
    const input = screen.querySelector<HTMLInputElement>('input[type="search"]')!
    expect(screen.querySelector(`label[for="${input.id}"]`)!.textContent).toBe('Rechercher')
    input.focus()
    input.value = 'cuisine'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    expect(document.activeElement).toBe(input)
    expect(screen.querySelectorAll('posts-view-list .ds-list')).toHaveLength(1)
    expect(rowsText(screen).join('|')).toContain('Cuisine')
  })

  it('shows Aucun créneau for a post without slot', () => {
    const { screen } = mount()
    const parking = [...screen.querySelectorAll('posts-view-list ul')].find(ul => ul.textContent?.includes('Parking'))!
    expect(parking.textContent).toContain('Aucun créneau')
  })

  it('shows status tones and labels', () => {
    const { screen } = mount()
    const statuses = [...screen.querySelectorAll('ds-status')]
    expect(statuses.find(s => s.textContent?.includes('1 / 3'))!.getAttribute('tone')).toBe('warning')
    chip(screen, 'À compléter (5)').click() // show everything
    const done = [...screen.querySelectorAll('ds-status')].find(s => s.textContent?.includes('1 / 1'))!
    expect(done.getAttribute('tone')).toBe('success')
  })

  it('Affecter emits assign with the slot id and names the slot', () => {
    const { screen } = mount()
    const heard = vi.fn()
    screen.addEventListener('assign', e => heard((e as CustomEvent).detail))
    const btn = screen.querySelector<HTMLButtonElement>('[aria-label="Affecter sur Bar samedi 18:00–20:00"]')!
    expect(btn.textContent?.trim()).toBe('+ Affecter')
    btn.click()
    expect(heard).toHaveBeenCalledWith({ slotId: 'bar-sam-18' })
  })

  it('post button and + Nouveau poste emit open-post', () => {
    const { screen } = mount()
    const heard = vi.fn()
    screen.addEventListener('open-post', e => heard((e as CustomEvent).detail))
    const header = [...screen.querySelectorAll('button')].find(b => b.textContent?.includes('Bar'))!
    expect(header.textContent).toContain('min 3')
    header.click()
    button(screen, '+ Nouveau poste').click()
    expect(heard.mock.calls).toEqual([[{ postId: 'bar' }], [{ postId: null }]])
    expect(button(screen, '+ Nouveau poste').classList.contains('ds-list__add')).toBe(true)
  })

  it('shows Aucun poste pour l\'instant. and the button for an empty list', () => {
    const { screen } = mount({ ...fixtureA, posts: [], schedule: null })
    expect(screen.textContent).toContain('Aucun poste pour l\'instant.')
    expect(button(screen, '+ Nouveau poste')).toBeTruthy()
  })

  it('says no slot matches (not no post) when filters hide every post', () => {
    const complete: CrewView = {
      ...fixtureA,
      posts: [{ id: 'p', name: 'Bar', minVolunteers: 1, location: '', slots: [{ id: 's', postId: 'p', window: { day: 'samedi', startTime: '10:00', endTime: '12:00' } }] }],
      schedule: { id: 'sc', editionId: 'e', assignments: [{ id: 'a', volunteerId: 'lea', slotId: 's' }] },
    }
    const { screen } = mount(complete)
    expect(screen.textContent).toContain('Aucun créneau ne correspond aux filtres.')
    expect(screen.textContent).not.toContain('Aucun poste pour l\'instant.')
    expect(button(screen, '+ Nouveau poste')).toBeTruthy()
    document.body.replaceChildren()
    const ro = mount(fixtureA, true).screen
    const input = ro.querySelector<HTMLInputElement>('input[type="search"]')!
    input.value = 'zzzz'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    expect(ro.textContent).toContain('Aucun créneau ne correspond aux filtres.')
    expect(ro.textContent).not.toContain('Aucun poste pour l\'instant.')
    expect([...ro.querySelectorAll('button')].map(b => b.textContent?.trim())).not.toContain('+ Nouveau poste')
  })

  it('shows a conflict status', () => {
    const view: CrewView = {
      ...fixtureA,
      schedule: {
        ...fixtureA.schedule!,
        assignments: [...fixtureA.schedule!.assignments, { id: 'a9', volunteerId: 'lea', slotId: 'accueil-sam' }],
      },
    }
    const { screen } = mount(view)
    const conflict = [...screen.querySelectorAll('ds-status')].filter(s => s.getAttribute('tone') === 'danger')
    expect(conflict.length).toBeGreaterThan(0)
    expect(conflict[0]!.textContent).toContain('Conflit')
  })

  it('shows the edition days notice only when none are configured and not read-only', () => {
    const none: CrewView = { ...fixtureA, editionDays: [] }
    const { screen } = mount(none)
    const notice = screen.querySelector('.ds-notice--info')!
    expect(notice.querySelector('.ds-notice__title')!.textContent).toBe('Indique les jours du festival')
    expect(notice.querySelector('.ds-notice__body')!.textContent).toBe('Ils servent aux horaires de « Mes créneaux ».')
    const link = notice.querySelector('a')!
    expect(link.textContent).toBe('Configurer l\'édition')
    expect(link.getAttribute('href')).toBe('/admin.html#edition')
    document.body.replaceChildren()
    expect(mount(none, true).screen.querySelector('.ds-notice')).toBeNull()
    document.body.replaceChildren()
    expect(mount(fixtureA).screen.querySelector('.ds-notice')).toBeNull()
  })

  it('has no axe violation, no style attribute, no Bootstrap class', async () => {
    const { screen } = mount({ ...fixtureA, editionDays: [] })
    const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.violations).toEqual([])
    expect(screen.querySelectorAll('[style]')).toHaveLength(0)
    for (const cls of ['btn', 'card', 'nav-link', 'tab-pane']) expect(screen.querySelector(`.${cls}`)).toBeNull()
  })
})
