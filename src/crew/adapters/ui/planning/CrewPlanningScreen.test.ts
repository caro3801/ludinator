import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './CrewPlanningScreen'
import type { CrewPlanningScreen } from './CrewPlanningScreen'
import { fixtureA } from '../../../application/planning/fixtureA'
import type { CrewView } from '../../../application/planning/CrewView'
import { fixtureMySlots } from '../../../application/mySlots/fixtureMySlots'
import type { DsMenu } from '../../../../design-system/components/DsMenu'
import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import '../../../../design-system/components/DsToaster'

function mount(view: CrewView = fixtureA, readonly = false) {
  const screen = document.createElement('crew-planning-screen') as CrewPlanningScreen
  const send = vi.fn().mockResolvedValue({})
  screen.send = send
  screen.toast = vi.fn()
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

const menu = (root: ParentNode): DsMenu => root.querySelector<DsMenu>('planning-filters-bar ds-menu')!
const trigger = (root: ParentNode): HTMLButtonElement => menu(root).querySelector('button')!
/** Opens « Trier par » and chooses, as a person does. */
function choose(root: ParentNode, value: string): void {
  trigger(root).click()
  menu(root).querySelector<HTMLButtonElement>(`[role="menuitemradio"][value="${value}"]`)!.click()
}

/** Labels of the buttons that are not hidden (the header button is kept, hidden, when it has no use). */
function shownButtons(root: ParentNode): string[] {
  return [...root.querySelectorAll('button')].filter(b => !b.closest('[hidden]')).map(b => b.textContent?.trim() ?? '')
}

function rowsText(root: ParentNode): string[] {
  return [...root.querySelectorAll('posts-view-list li')].map(li => li.textContent?.replace(/\s+/g, ' ').trim() ?? '')
}

beforeAll(() => {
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

afterEach(() => document.body.replaceChildren())

const showVue = (screen: ParentNode, vue: 'posts' | 'volunteers' | 'deroule') =>
  screen.querySelector<HTMLButtonElement>(`ds-segmented[label="Vue"] button[value="${vue}"]`)!.click()
const showVolunteersView = (screen: ParentNode) => showVue(screen, 'volunteers')

describe('CrewPlanningScreen', () => {
  it('stacks its content with the design-system gap', () => {
    const { screen } = mount()
    expect(screen.classList.contains('ds-stack')).toBe(true)
    const pane = screen.querySelector('ds-segmented[label="Vue"]')!.parentElement!
    expect(pane.classList.contains('ds-stack')).toBe(true)
    // The loading status shares one block with the section: empty, it must not add a gap to the stack.
    const [status, section] = pane.lastElementChild!.children
    expect(status!.getAttribute('role')).toBe('status')
    expect(section!.matches('section.ds-section')).toBe(true)
  })

  it('starts with a single visually hidden h1 « Crew » (the page has no other heading of level 1)', () => {
    const { screen } = mount()
    const h1s = screen.querySelectorAll('h1')
    expect(h1s).toHaveLength(1)
    expect(h1s[0]!.textContent).toBe('Crew')
    expect(h1s[0]!.classList.contains('ds-visually-hidden')).toBe(true)
    expect(screen.firstElementChild).toBe(h1s[0])
  })

  it('has the Crew and Vue segmented controls with their labels', () => {
    const { screen } = mount()
    const [crew, vue] = [...screen.querySelectorAll('ds-segmented')]
    expect(crew!.getAttribute('label')).toBe('Crew')
    expect([...crew!.querySelectorAll('button')].map(b => [b.value, b.textContent])).toEqual([
      ['mine', 'Mes créneaux'], ['planning', 'Planning'], ['stats', 'Statistiques'],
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
    const todo = chip(screen, 'À compléter 5')
    expect(todo.classList.contains('ds-chip--warning')).toBe(true)
    expect(todo.querySelector('.ds-chip__count')!.textContent).toBe('5')
    expect(screen.querySelector('.ds-chips[aria-label="Jours"]')!.classList.contains('ds-chips--joined')).toBe(true)
  })

  it('turns À compléter on and off without any icon: its width hardly moves', () => {
    const { screen } = mount()
    const todo = chip(screen, 'À compléter 5')
    expect(todo.getAttribute('aria-pressed')).toBe('true')
    todo.click()
    expect(todo.getAttribute('aria-pressed')).toBe('false')
    expect(screen.querySelector('planning-filters-bar .ds-chip ds-icon')).toBeNull()
  })

  it('presses À compléter by default for an admin, not in read-only', () => {
    expect(chip(mount().screen, 'À compléter 5').getAttribute('aria-pressed')).toBe('true')
    document.body.replaceChildren()
    const ro = mount(fixtureA, true).screen
    expect(chip(ro, 'À compléter 5').getAttribute('aria-pressed')).toBe('false')
    expect(shownButtons(ro)).not.toContain('+ Nouveau poste')
    expect(ro.querySelectorAll('[aria-label^="Affecter sur"]')).toHaveLength(0)
  })

  it('a day chip toggles aria-pressed and filters the rows', () => {
    const { screen } = mount(fixtureA, true)
    const sam = chip(screen, 'Samedi')
    sam.click()
    expect(sam.getAttribute('aria-pressed')).toBe('true')
    const text = rowsText(screen).join('|')
    expect(text).toContain('18:00–20:00')
    expect(text).not.toContain('14:00–18:00')
    expect(text).not.toContain('10:00–12:00')
    sam.click()
    expect(sam.getAttribute('aria-pressed')).toBe('false')
  })

  it('updates the À compléter count with the day filter', () => {
    const { screen } = mount()
    chip(screen, 'Samedi').click()
    expect(chip(screen, 'À compléter 2')).toBeTruthy()
  })

  it('forgets a pressed day whose chip disappeared after the festival days changed', () => {
    const { screen } = mount(fixtureA, true)
    chip(screen, 'Samedi').click()
    expect(rowsText(screen).join('|')).not.toContain('10:00–12:00')
    screen.view = { ...fixtureA, editionDays: ['2026-07-03', '2026-07-05'] }
    expect(screen.querySelector('.ds-chips[aria-label="Jours"] [aria-pressed="true"]')).toBeNull()
    expect(rowsText(screen).join('|')).toContain('10:00–12:00')
  })

  it('renders the active view and the filters bar once per update', () => {
    const { screen } = mount()
    const list = screen.querySelector('posts-view-list')!
    const todo = chip(screen, 'À compléter 5')
    const listRenders = vi.spyOn(list, 'replaceChildren')
    const todoRenders = vi.spyOn(todo, 'replaceChildren')
    screen.view = { ...fixtureA }
    expect(listRenders).toHaveBeenCalledTimes(1)
    expect(todoRenders).toHaveBeenCalledTimes(1)
    showVolunteersView(screen)
    const rowRenders = vi.spyOn(screen.querySelector('volunteers-view-list')!, 'replaceChildren')
    screen.view = { ...fixtureA }
    expect(rowRenders).toHaveBeenCalledTimes(1)
  })

  it('searches by text without losing focus', () => {
    const { screen } = mount(fixtureA, true)
    const input = screen.querySelector<HTMLInputElement>('input[type="search"]')!
    expect(input.getAttribute('aria-label')).toBe('Rechercher')
    expect(input.placeholder).toBe('Rechercher')
    input.focus()
    input.value = 'cuisine'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    expect(document.activeElement).toBe(input)
    expect(screen.querySelectorAll('posts-view-list .ds-list')).toHaveLength(1)
    expect(screen.querySelector('posts-view-list h3')!.textContent).toBe('Cuisine')
  })

  it('shows Aucun créneau for a post without slot', () => {
    const { screen } = mount()
    const parking = [...screen.querySelectorAll('posts-view-list > section')].find(s => s.querySelector('h3')!.textContent === 'Parking')!
    expect(parking.textContent).toContain('Aucun créneau')
  })

  it('shows status tones and labels', () => {
    const { screen } = mount()
    const statuses = [...screen.querySelectorAll('ds-status')]
    expect(statuses.find(s => s.textContent?.includes('1 / 3'))!.getAttribute('tone')).toBe('warning')
    chip(screen, 'À compléter 5').click() // show everything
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

  it('« Modifier » and + Nouveau poste emit open-post', () => {
    const { screen } = mount()
    const heard = vi.fn()
    screen.addEventListener('open-post', e => heard((e as CustomEvent).detail))
    screen.querySelector<HTMLButtonElement>('[aria-label="Modifier Bar"]')!.click()
    button(screen, '+ Nouveau poste').click()
    expect(heard.mock.calls).toEqual([[{ postId: 'bar' }], [{ postId: null }]])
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
    chip(screen, 'Samedi').click()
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
    expect(shownButtons(ro)).not.toContain('+ Nouveau poste')
  })

  it('read-only: no « Modifier », no « + Nouveau poste », the titles stay', () => {
    const { screen } = mount(fixtureA, true)
    expect(screen.querySelectorAll('posts-view-list button')).toHaveLength(0)
    expect(screen.querySelectorAll('posts-view-list .ds-section__actions')).toHaveLength(0)
    expect(shownButtons(screen)).not.toContain('+ Nouveau poste')
    expect([...screen.querySelectorAll('posts-view-list h3')].map(h => h.textContent))
      .toEqual(['Accueil', 'Bar', 'Cuisine', 'Montage', 'Parking'])
    expect(screen.querySelector('posts-view-list .ds-section__meta')!.textContent).toBe('min 1, complet')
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

  it('no row of the posts opens anything: the chevron is left out', () => {
    expect(mount().screen.querySelector('posts-view-list .ds-list__item--open')).toBeNull()
  })

  it('shows each post as a section: its name as a title, then only its slots in the list', () => {
    const { screen } = mount()
    const posts = [...screen.querySelectorAll('posts-view-list > section.ds-section')]
    expect(posts.map(s => s.querySelector('h3')!.textContent)).toEqual(['Bar', 'Montage', 'Parking'])
    const bar = posts[0]!
    expect(document.getElementById(bar.getAttribute('aria-labelledby')!)!.textContent).toBe('Bar')
    expect(bar.querySelector('h3 button, h3 a')).toBeNull()
    const heading = bar.querySelector('.ds-section__header > .ds-section__heading')!
    expect([...heading.children].map(e => e.textContent)).toEqual(['Bar', 'min 3, 3 à compléter'])
    expect(heading.querySelector('.ds-section__meta')!.textContent).toBe('min 3, 3 à compléter')
    const edit = bar.querySelector<HTMLButtonElement>('.ds-section__heading + .ds-section__actions button')!
    expect([edit.textContent, edit.getAttribute('aria-label'), edit.dataset.key]).toEqual(['Modifier', 'Modifier Bar', 'post:bar'])
    expect(bar.querySelectorAll('.ds-list > li')).toHaveLength(3)
    expect(bar.querySelector('.ds-list')!.textContent).not.toContain('Bar')
    expect(posts[2]!.querySelector('.ds-list')!.textContent).toBe('Aucun créneau')
  })

  it('leaves 1rem between the toolbar and the posts, 0.5rem before the other views', () => {
    const { screen } = mount()
    const block = () => screen.querySelector('planning-filters-bar')!.parentElement!.className
    expect(block()).toBe('ds-stack')
    for (const [vue, expected] of [['volunteers', 'ds-stack ds-stack--tight'], ['deroule', 'ds-stack ds-stack--tight'], ['posts', 'ds-stack']] as const) {
      showVue(screen, vue)
      expect([vue, block()]).toEqual([vue, expected])
    }
  })

  it('puts the title and « + Nouveau poste » above the toolbar, the toolbar right above the posts', () => {
    const { screen } = mount()
    const section = screen.querySelector('planning-filters-bar')!.closest('section')!
    expect(section.matches('section.ds-section')).toBe(true)
    expect(document.getElementById(section.getAttribute('aria-labelledby')!)!.tagName).toBe('H2')
    expect(section.querySelector(':scope > .ds-section__header > .ds-section__heading > h2')!.textContent).toMatch(/^Postes/)
    const add = section.querySelector<HTMLButtonElement>(':scope > .ds-section__header button[data-key="add-post"]')!
    expect([add.textContent, add.className]).toEqual(['+ Nouveau poste', 'ds-button ds-button--secondary'])
    expect(section.querySelector('planning-filters-bar')!.classList.contains('ds-toolbar')).toBe(true)
    expect(section.querySelector('planning-filters-bar')!.nextElementSibling!.querySelector('posts-view-list')).not.toBeNull()
    expect(screen.querySelector('posts-view-list')!.className).toBe('ds-sections ds-sections--nested')
  })

  it('titles the section after the view, with one action at a time, on the same nodes', () => {
    const { screen } = mount()
    const bar = screen.querySelector('planning-filters-bar')!
    const title = bar.closest('section')!.querySelector('h2')!
    const add = button(screen, '+ Nouveau poste')
    const addVolunteers = button(screen, '+ Ajouter des bénévoles')
    const seen = (['posts', 'volunteers', 'deroule', 'posts'] as const).map(vue => {
      showVue(screen, vue)
      screen.view = { ...fixtureA }
      return [title.textContent, add.hidden, addVolunteers.hidden]
    })
    expect(seen).toEqual([
      ['Postes (3 sur 5)', false, true], ['Bénévoles (6)', true, false], ['Déroulé', true, true], ['Postes (3 sur 5)', false, true],
    ])
    expect(title.isConnected && add.isConnected && bar.isConnected).toBe(true)
  })

  it('offers « + Nouveau poste » only once there is a state to add to', () => {
    const screen = document.createElement('crew-planning-screen') as CrewPlanningScreen
    document.body.append(screen)
    expect(shownButtons(screen)).not.toContain('+ Nouveau poste')
    screen.view = fixtureA
    expect(shownButtons(screen)).toContain('+ Nouveau poste')
  })

  it('two posts with the same name: each « Modifier » opens its own post', () => {
    const twin = { ...fixtureA.posts.find(p => p.id === 'bar')!, id: 'bar2', slots: [] }
    const { screen } = mount({ ...fixtureA, posts: [...fixtureA.posts, twin] })
    const heard = vi.fn()
    screen.addEventListener('open-post', e => heard((e as CustomEvent).detail.postId))
    const edits = [...screen.querySelectorAll<HTMLButtonElement>('[aria-label="Modifier Bar"]')]
    expect(edits).toHaveLength(2)
    for (const edit of edits) edit.click()
    expect(heard.mock.calls.flat().sort()).toEqual(['bar', 'bar2'])
  })

  it('gives each post title its own valid id, whatever the post id holds', () => {
    const ids = ['a b', 'a_b', 'a\tb', 'a%20b', 'é"<', '\ud800', 'A', 'a']
    const { screen } = mount({ ...fixtureA, posts: ids.map(id => ({ id, name: 'Bar', minVolunteers: 1, location: '', slots: [] })) })
    const titles = [...screen.querySelectorAll('posts-view-list h3')]
    expect(new Set(titles.map(t => t.id)).size).toBe(ids.length)
    for (const title of titles) {
      expect(title.id).toMatch(/^[A-Za-z][\w-]*$/)
      expect(title.closest('section')!.getAttribute('aria-labelledby')).toBe(title.id)
    }
  })

  it('keeps the search text and its focus when a new state arrives', () => {
    const { screen } = mount()
    const input = screen.querySelector<HTMLInputElement>('input[type="search"]')!
    input.focus()
    input.value = 'bar'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    screen.view = { ...fixtureA }
    expect(screen.querySelector('input[type="search"]')).toBe(input)
    expect(input.value).toBe('bar')
    expect(document.activeElement).toBe(input)
  })

  describe('sort', () => {
    const options = (screen: ParentNode) => menu(screen).options.map(o => o.label)
    const postNames = (screen: ParentNode) => [...screen.querySelectorAll('posts-view-list h3')].map(h => h.textContent)
    const volunteerNames = (screen: ParentNode) => [...screen.querySelectorAll('volunteers-view-list .ds-list__title')].map(t => t.textContent)

    it('sorts the shown view, remembers it, and keeps the focus on the menu', () => {
      const { screen } = mount(fixtureA, true)
      const save = vi.fn()
      screen.sortStore = { load: () => ({ posts: 'name', volunteers: 'hours-desc' }), save }
      expect(trigger(screen).getAttribute('aria-label')).toBe('Trier par : Nom (A → Z)')
      expect(options(screen)).toEqual(['Nom (A → Z)', "À compléter d'abord"])
      expect(postNames(screen)).toEqual(['Accueil', 'Bar', 'Cuisine', 'Montage', 'Parking'])

      const sort = menu(screen)
      choose(screen, 'todo')
      expect(postNames(screen)).toEqual(['Bar', 'Montage', 'Accueil', 'Cuisine', 'Parking'])
      expect(save).toHaveBeenLastCalledWith({ posts: 'todo', volunteers: 'hours-desc' })
      screen.view = { ...fixtureA }
      expect(document.activeElement).toBe(trigger(screen))
      expect(menu(screen)).toBe(sort)
      expect(sort.value).toBe('todo')

      showVolunteersView(screen)
      expect(options(screen)).toEqual([
        'Nom (A → Z)', "Moins d'heures d'abord", "Plus d'heures d'abord", "Conflits d'abord",
      ])
      expect(menu(screen).value).toBe('hours-desc')
      expect(volunteerNames(screen)).toEqual(['Karim', 'Inès', 'Max', 'Léa', 'Tom', 'Paul'])
      choose(screen, 'hours-asc')
      expect(volunteerNames(screen)).toEqual(['Paul', 'Léa', 'Tom', 'Inès', 'Max', 'Karim'])
      expect(save).toHaveBeenLastCalledWith({ posts: 'todo', volunteers: 'hours-asc' })
      expect(save).toHaveBeenCalledTimes(2)

      showVue(screen, 'posts')
      expect(menu(screen).value).toBe('todo')
    })

    it('comes right after the search, and is not offered in the Déroulé', () => {
      const { screen } = mount()
      const field = menu(screen)
      expect(field.previousElementSibling!.matches('.ds-search')).toBe(true)
      expect(field.previousElementSibling!.querySelector('input[type="search"]')).not.toBeNull()
      expect(field.hidden).toBe(false)
      showVue(screen, 'deroule')
      expect(field.hidden).toBe(true)
      screen.view = { ...fixtureA }
      expect(field.hidden).toBe(true)
      showVue(screen, 'posts')
      expect(field.hidden).toBe(false)
    })

    it('a new state leaves an open menu alone: same choices, same focus', () => {
      const { screen } = mount()
      trigger(screen).click()
      const items = [...menu(screen).querySelectorAll<HTMLElement>('[role="menuitemradio"]')]
      items[1].focus()
      screen.view = { ...fixtureA }
      expect(menu(screen).open).toBe(true)
      expect([...menu(screen).querySelectorAll('[role="menuitemradio"]')]).toEqual(items)
      expect(document.activeElement).toBe(items[1])
    })

    it('only `sort-change` leaves the bar, not the `change` of its menu', () => {
      const { screen } = mount()
      const change = vi.fn()
      screen.addEventListener('change', change)
      choose(screen, 'todo')
      expect(change).not.toHaveBeenCalled()
    })

    it('shows the remembered sort before the first state', () => {
      const screen = document.createElement('crew-planning-screen') as CrewPlanningScreen
      document.body.append(screen)
      screen.sortStore = { load: () => ({ posts: 'todo', volunteers: 'name' }), save: vi.fn() }
      expect(menu(screen).value).toBe('todo')
      screen.view = fixtureA
      expect(postNames(screen)[0]).toBe('Bar')
    })
  })

  it('hides the « Jours » group while there is no day: an empty group would take a gap in the toolbar', () => {
    const { screen } = mount({ ...fixtureA, posts: [], schedule: null, editionDays: [] })
    const days = screen.querySelector<HTMLElement>('.ds-chips[aria-label="Jours"]')!
    expect(days.hidden).toBe(true)
    showVolunteersView(screen)
    showVue(screen, 'posts')
    expect(days.hidden).toBe(true)
    screen.view = fixtureA
    expect(days.hidden).toBe(false)
  })

  describe('post drawer', () => {
    const toastOf = (screen: CrewPlanningScreen) => screen.toast as unknown as ReturnType<typeof vi.fn>
    const lastToast = (screen: CrewPlanningScreen) => toastOf(screen).mock.calls.at(-1)![0] as ToastOptions
    const header = (screen: ParentNode, name: string) =>
      [...screen.querySelectorAll<HTMLButtonElement>('posts-view-list [data-key^="post:"]')].find(b => b.getAttribute('aria-label') === `Modifier ${name}`)!
    const drawerOf = (screen: ParentNode) => screen.querySelector('ds-drawer') as HTMLElement & { close(): void }

    it('opens a drawer headed by the post name with the post drawer inside', () => {
      const { screen } = mount()
      header(screen, 'Bar').click()
      const drawer = drawerOf(screen)
      expect(drawer.getAttribute('heading')).toBe('Bar')
      expect(drawer.querySelector('.ds-drawer__body post-drawer')).not.toBeNull()
      expect(drawer.querySelector('dialog')!.hasAttribute('open')).toBe(true)
    })

    it('opens « Nouveau poste » for + Nouveau poste', () => {
      const { screen } = mount()
      button(screen, '+ Nouveau poste').click()
      expect(drawerOf(screen).getAttribute('heading')).toBe('Nouveau poste')
    })

    it('slot deletion: hidden at once, nothing sent on Annuler, restored', () => {
      const { screen, send } = mount()
      header(screen, 'Bar').click()
      const del = () => drawerOf(screen).querySelector<HTMLButtonElement>('[aria-label="Supprimer le créneau samedi 18:00–20:00"]')
      del()!.click()
      const toast = lastToast(screen)
      expect(toast.message).toBe('Créneau supprimé')
      expect(toast.actionLabel).toBe('Annuler')
      expect(del()).toBeNull()
      expect(screen.querySelector('[aria-label="Affecter sur Bar samedi 18:00–20:00"]')).toBeNull()
      toast.onAction!()
      toast.onClose!('action')
      expect(send).not.toHaveBeenCalled()
      expect(del()).not.toBeNull()
      expect(screen.querySelector('[aria-label="Affecter sur Bar samedi 18:00–20:00"]')).not.toBeNull()
    })

    it.each(['dismiss', 'replaced', 'disconnect'] as const)('slot deletion is sent when the toast closes (%s)', reason => {
      const { screen, send } = mount()
      header(screen, 'Bar').click()
      drawerOf(screen).querySelector<HTMLButtonElement>('[aria-label="Supprimer le créneau samedi 18:00–20:00"]')!.click()
      expect(send).not.toHaveBeenCalled()
      lastToast(screen).onClose!(reason)
      expect(send).toHaveBeenCalledWith('RemoveSlotFromPost', { postId: 'bar', slotId: 'bar-sam-18' })
    })

    it('post deletion closes the drawer, hides the post, and sends DeletePost when the toast closes', () => {
      const { screen, send } = mount()
      header(screen, 'Bar').click()
      button(drawerOf(screen), 'Supprimer le poste').click()
      const toast = lastToast(screen)
      expect(toast.message).toBe('Poste supprimé')
      expect(toast.actionLabel).toBe('Annuler')
      expect(drawerOf(screen).querySelector('dialog')!.hasAttribute('open')).toBe(false)
      expect(header(screen, 'Bar')).toBeUndefined()
      expect(send).not.toHaveBeenCalled()
      toast.onClose!('dismiss')
      expect(send).toHaveBeenCalledWith('DeletePost', { postId: 'bar' })
    })

    it('sends a pending deletion when the page is left (pagehide), not again when the toast closes', () => {
      const { screen, send } = mount()
      header(screen, 'Bar').click()
      button(drawerOf(screen), 'Supprimer le poste').click()
      expect(send).not.toHaveBeenCalledWith('DeletePost', { postId: 'bar' })
      window.dispatchEvent(new Event('pagehide'))
      expect(send).toHaveBeenCalledWith('DeletePost', { postId: 'bar' })
      lastToast(screen).onClose!('dismiss')
      expect(send.mock.calls.filter(c => c[0] === 'DeletePost')).toHaveLength(1)
    })

    it('stops listening to pagehide once removed from the page', () => {
      const { screen, send } = mount()
      header(screen, 'Bar').click()
      button(drawerOf(screen), 'Supprimer le poste').click()
      screen.remove()
      window.dispatchEvent(new Event('pagehide'))
      expect(send).not.toHaveBeenCalledWith('DeletePost', { postId: 'bar' })
    })

    it('restores a hidden item and toasts the message when the deletion is refused', async () => {
      const { screen, send } = mount()
      send.mockRejectedValue(new Error('Post not found: bar'))
      header(screen, 'Bar').click()
      button(drawerOf(screen), 'Supprimer le poste').click()
      lastToast(screen).onClose!('dismiss')
      await new Promise(r => setTimeout(r, 0))
      expect(toastOf(screen)).toHaveBeenLastCalledWith({ message: "Poste « Bar » non supprimé : cet élément n'existe plus.", waitForAction: true })
      expect(header(screen, 'Bar')).toBeDefined()
    })

    it('does not toast forbidden', async () => {
      const { screen, send } = mount()
      send.mockRejectedValue(new Error('forbidden'))
      header(screen, 'Bar').click()
      button(drawerOf(screen), 'Supprimer le poste').click()
      const calls = toastOf(screen).mock.calls.length
      lastToast(screen).onClose!('dismiss')
      await new Promise(r => setTimeout(r, 0))
      expect(toastOf(screen).mock.calls.length).toBe(calls)
    })

    it('keeps focus on the same « + Affecter » or header button after a new view', () => {
      const { screen } = mount()
      const affecter = screen.querySelector<HTMLButtonElement>('[aria-label="Affecter sur Bar samedi 18:00–20:00"]')!
      affecter.focus()
      screen.view = { ...fixtureA }
      const next = screen.querySelector<HTMLButtonElement>('[aria-label="Affecter sur Bar samedi 18:00–20:00"]')!
      expect(next).not.toBe(affecter)
      expect(document.activeElement).toBe(next)
      header(screen, 'Montage').focus()
      screen.view = { ...fixtureA }
      expect(document.activeElement).toBe(header(screen, 'Montage'))
      const add = button(screen, '+ Nouveau poste')
      add.focus()
      screen.view = { ...fixtureA }
      expect(document.activeElement).toBe(button(screen, '+ Nouveau poste'))
    })

    it('returns focus to the current header button when the drawer closes after a new view', () => {
      const { screen } = mount()
      const old = header(screen, 'Bar')
      old.focus()
      old.click()
      const nom = [...drawerOf(screen).querySelectorAll('label')].find(l => l.textContent === 'Nom')!
      drawerOf(screen).querySelector<HTMLInputElement>(`#${nom.htmlFor}`)!.focus() // focus is inside the drawer
      screen.view = { ...fixtureA }
      const current = header(screen, 'Bar')
      expect(current).not.toBe(old)
      expect(document.activeElement).not.toBe(current)
      drawerOf(screen).close()
      expect(document.activeElement).toBe(current)
    })

    it('falls back to + Nouveau poste when the opener post is gone at close', () => {
      const { screen } = mount()
      const old = header(screen, 'Bar')
      old.focus()
      old.click()
      const nom = [...drawerOf(screen).querySelectorAll('label')].find(l => l.textContent === 'Nom')!
      drawerOf(screen).querySelector<HTMLInputElement>(`#${nom.htmlFor}`)!.focus()
      screen.view = { ...fixtureA, posts: fixtureA.posts.filter(p => p.id !== 'bar') }
      drawerOf(screen).close()
      expect(document.activeElement).toBe(button(screen, '+ Nouveau poste'))
    })

    it('never gives the focus to a hidden + Nouveau poste', () => {
      const { screen } = mount()
      header(screen, 'Bar').click()
      const focused = vi.spyOn(button(screen, '+ Nouveau poste'), 'focus')
      screen.readonly = true
      drawerOf(screen).close()
      expect(focused).not.toHaveBeenCalled()
    })

    it('feeds the drawer the latest view', () => {
      const { screen } = mount()
      header(screen, 'Bar').click()
      screen.view = { ...fixtureA, posts: fixtureA.posts.map(p => p.id === 'bar' ? { ...p, location: 'Chapiteau' } : p) }
      const lieu = [...drawerOf(screen).querySelectorAll('label')].find(l => l.textContent === 'Lieu')!
      expect(drawerOf(screen).querySelector<HTMLInputElement>(`#${lieu.htmlFor}`)!.value).toBe('Chapiteau')
    })
  })
  describe('assign drawer', () => {
    const drawerOf = (screen: ParentNode) => screen.querySelector('ds-drawer') as HTMLElement & { close(): void }
    const assignBtn = (screen: ParentNode, slotId: string) =>
      screen.querySelector<HTMLButtonElement>(`posts-view-list [data-key="assign:${slotId}"]`)
    const filled = (...slots: string[]): CrewView => ({
      ...fixtureA,
      schedule: {
        ...fixtureA.schedule!,
        assignments: [...fixtureA.schedule!.assignments, ...slots.map((slotId, i) => ({ id: `n${i}`, volunteerId: ['tom', 'ines', 'karim'][i], slotId }))],
      },
    })

    it('« Annuler » after the drawer closed still unassigns once the assignment shows up', async () => {
      const { screen, send } = mount()
      assignBtn(screen, 'bar-sam-18')!.click()
      drawerOf(screen).querySelector<HTMLButtonElement>('[aria-label="Affecter Tom"]')!.click()
      await new Promise(r => setTimeout(r, 0))
      const undo = (screen.toast as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1)![0] as ToastOptions
      drawerOf(screen).close()
      await Promise.resolve()
      undo.onAction!()
      screen.view = filled('bar-sam-18')
      expect(send).toHaveBeenLastCalledWith('UnassignVolunteer', { assignmentId: 'n0' })
    })

    it('opens a drawer headed Affecter : Bar 18:00–20:00 with the assign drawer inside', () => {
      const { screen } = mount()
      assignBtn(screen, 'bar-sam-18')!.click()
      const drawer = drawerOf(screen)
      expect(drawer.getAttribute('heading')).toBe('Affecter : Bar 18:00–20:00')
      expect(drawer.querySelector('.ds-drawer__body assign-drawer')).not.toBeNull()
      expect(drawer.querySelector('dialog')!.hasAttribute('open')).toBe(true)
    })

    it('sends the assignment through the screen', () => {
      const { screen, send } = mount()
      assignBtn(screen, 'bar-sam-18')!.click()
      drawerOf(screen).querySelector<HTMLButtonElement>('[aria-label="Affecter Tom"]')!.click()
      expect(send).toHaveBeenCalledWith('AssignVolunteer', { volunteerId: 'tom', slotId: 'bar-sam-18' })
    })

    it('closes when the minimum is reached and focuses the current « + Affecter »', () => {
      const { screen } = mount()
      chip(screen, 'À compléter 5').click() // show everything: the completed slot stays listed
      assignBtn(screen, 'bar-sam-18')!.click()
      screen.view = filled('bar-sam-18')
      expect(drawerOf(screen).querySelector('dialog')!.hasAttribute('open')).toBe(true)
      screen.view = filled('bar-sam-18', 'bar-sam-18')
      expect(drawerOf(screen).querySelector('dialog')!.hasAttribute('open')).toBe(false)
      expect(document.activeElement).toBe(assignBtn(screen, 'bar-sam-18'))
    })

    it('falls back to the post header button when the filter hid the completed slot', () => {
      const { screen } = mount()
      assignBtn(screen, 'bar-sam-18')!.click()
      screen.view = filled('bar-sam-18')
      screen.view = filled('bar-sam-18', 'bar-sam-18')
      // todoOnly is the default: bar-sam-18 is hidden, the post still has todo slots.
      expect(assignBtn(screen, 'bar-sam-18')).toBeNull()
      expect(document.activeElement).toBe(screen.querySelector('posts-view-list [data-key="post:bar"]'))
    })

    it('falls back to + Nouveau poste when the post disappears too', () => {
      const view: CrewView = {
        ...fixtureA,
        posts: fixtureA.posts.map(p => p.id === 'bar' ? { ...p, minVolunteers: 2, slots: [p.slots[1]] } : p),
      }
      const { screen } = mount(view)
      assignBtn(screen, 'bar-sam-18')!.click()
      // Bar is complete with one more person: with todoOnly, the whole post leaves the list.
      screen.view = { ...view, schedule: { ...view.schedule!, assignments: [...view.schedule!.assignments, { id: 'z', volunteerId: 'tom', slotId: 'bar-sam-18' }] } }
      expect(screen.querySelector('posts-view-list [data-key="post:bar"]')).toBeNull()
      expect(document.activeElement).toBe(button(screen, '+ Nouveau poste'))
    })

    it('stays open when opened on an already complete slot', () => {
      const { screen } = mount(filled('bar-sam-18', 'bar-sam-18'))
      chip(screen, 'À compléter 4').click()
      assignBtn(screen, 'bar-sam-18')!.click()
      screen.view = filled('bar-sam-18', 'bar-sam-18')
      expect(drawerOf(screen).querySelector('dialog')!.hasAttribute('open')).toBe(true)
    })
  })
  describe('volunteers view', () => {
    const lastToast = (screen: CrewPlanningScreen) =>
      (screen.toast as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1)![0] as ToastOptions
    const drawerOf = (screen: ParentNode) => screen.querySelector('ds-drawer') as HTMLElement & { close(): void }
    const showVolunteers = (screen: ParentNode) =>
      [...screen.querySelectorAll('ds-segmented')][1]!.querySelector<HTMLButtonElement>('button[value="volunteers"]')!.click()
    const row = (screen: ParentNode, id: string) =>
      screen.querySelector<HTMLButtonElement>(`volunteers-view-list [data-key="volunteer:${id}"]`)

    it('shows the volunteers list instead of the posts', () => {
      const { screen } = mount()
      expect(screen.querySelector('volunteers-view-list')).toBeNull()
      showVolunteers(screen)
      expect(screen.querySelector('posts-view-list')).toBeNull()
      expect(row(screen, 'karim')).not.toBeNull()
    })

    it('hides the day chips and « À compléter » in the Bénévoles view, keeps the search and the filter state (R31)', () => {
      const { screen } = mount()
      chip(screen, 'Samedi').click()
      const days = screen.querySelector<HTMLElement>('.ds-chips[aria-label="Jours"]')!
      const filters = screen.querySelector<HTMLElement>('.ds-chips[aria-label="Filtres"]')!
      expect(days.hidden || filters.hidden).toBe(false)
      showVolunteers(screen)
      expect(days.hidden).toBe(true)
      expect(filters.hidden).toBe(true)
      expect(screen.querySelector<HTMLInputElement>('input[type="search"]')!.closest('[hidden]')).toBeNull()
      ;[...screen.querySelectorAll('ds-segmented')][1]!.querySelector<HTMLButtonElement>('button[value="posts"]')!.click()
      expect(days.hidden).toBe(false)
      expect(filters.hidden).toBe(false)
      expect(chip(screen, 'Samedi').getAttribute('aria-pressed')).toBe('true')
    })

    it('search applies to the volunteers', () => {
      const { screen } = mount()
      showVolunteers(screen)
      const input = screen.querySelector<HTMLInputElement>('input[type="search"]')!
      input.value = 'kar'
      input.dispatchEvent(new Event('input', { bubbles: true }))
      expect(screen.querySelectorAll('volunteers-view-list [data-key^="volunteer:"]')).toHaveLength(1)
    })

    it('opens the volunteer drawer headed by the name', () => {
      const { screen } = mount()
      showVolunteers(screen)
      row(screen, 'karim')!.click()
      const drawer = drawerOf(screen)
      expect(drawer.getAttribute('heading')).toBe('Karim')
      expect(drawer.querySelector('.ds-drawer__body volunteer-drawer')).not.toBeNull()
      expect(drawer.querySelector('dialog')!.hasAttribute('open')).toBe(true)
    })

    it('a closed volunteer drawer never renames the post drawer opened next (heading stays « Bar »)', async () => {
      const { screen } = mount()
      showVolunteers(screen)
      row(screen, 'ines')!.click()
      expect(drawerOf(screen).getAttribute('heading')).toBe('Inès')
      drawerOf(screen).close()
      await Promise.resolve()
      ;[...screen.querySelectorAll('ds-segmented')][1]!.querySelector<HTMLButtonElement>('button[value="posts"]')!.click()
      screen.querySelector<HTMLButtonElement>('posts-view-list [data-key="post:bar"]')!.click()
      expect(drawerOf(screen).getAttribute('heading')).toBe('Bar')
      screen.view = { ...fixtureA }
      expect(drawerOf(screen).getAttribute('heading')).toBe('Bar')
    })

    it('read-only: no add button and no clickable row', () => {
      const { screen } = mount(fixtureA, true)
      showVolunteers(screen)
      expect(screen.querySelector('volunteers-view-list button')).toBeNull()
      expect(shownButtons(screen)).not.toContain('+ Ajouter des bénévoles')
      expect(screen.querySelector('ds-drawer')).toBeNull()
    })

    it('deletion: closes the drawer, hides the volunteer, sends DeleteVolunteer when the toast closes', () => {
      const { screen, send } = mount()
      showVolunteers(screen)
      row(screen, 'karim')!.click()
      ;[...drawerOf(screen).querySelectorAll('button')].find(b => b.textContent === 'Supprimer le bénévole')!.click()
      const toast = lastToast(screen)
      expect(toast.message).toBe('Bénévole supprimé')
      expect(toast.actionLabel).toBe('Annuler')
      expect(drawerOf(screen).querySelector('dialog')!.hasAttribute('open')).toBe(false)
      expect(row(screen, 'karim')).toBeNull()
      expect(send).not.toHaveBeenCalled()
      toast.onClose!('dismiss')
      expect(send).toHaveBeenCalledWith('DeleteVolunteer', { volunteerId: 'karim' })
    })

    it('deletion cancelled: nothing sent and the volunteer is back', () => {
      const { screen, send } = mount()
      showVolunteers(screen)
      row(screen, 'karim')!.click()
      ;[...drawerOf(screen).querySelectorAll('button')].find(b => b.textContent === 'Supprimer le bénévole')!.click()
      const toast = lastToast(screen)
      toast.onAction!()
      toast.onClose!('action')
      expect(send).not.toHaveBeenCalled()
      expect(row(screen, 'karim')).not.toBeNull()
    })

    it('returns the focus to the volunteer row on close, else to « + Ajouter des bénévoles »', () => {
      const { screen } = mount()
      showVolunteers(screen)
      const old = row(screen, 'tom')!
      old.focus()
      old.click()
      screen.view = { ...fixtureA }
      drawerOf(screen).close()
      expect(document.activeElement).toBe(row(screen, 'tom'))

      row(screen, 'tom')!.click()
      screen.view = { ...fixtureA, volunteers: fixtureA.volunteers.filter(v => v.id !== 'tom') }
      drawerOf(screen).close()
      expect(document.activeElement).toBe(button(screen, '+ Ajouter des bénévoles'))
    })

    it('has no axe violation, no style attribute, no Bootstrap class', async () => {
      const { screen } = mount()
      showVolunteers(screen)
      row(screen, 'lea')!.click()
      const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
      expect(res.violations).toEqual([])
      expect(screen.querySelectorAll('[style]')).toHaveLength(0)
    })
  })
  describe('add volunteers panel', () => {
    const toastOf = (screen: CrewPlanningScreen) => screen.toast as unknown as ReturnType<typeof vi.fn>
    const lastToast = (screen: CrewPlanningScreen) => toastOf(screen).mock.calls.at(-1)![0] as ToastOptions
    const drawerOf = (screen: ParentNode) => screen.querySelector('ds-drawer') as HTMLElement & { close(): void }
    const isOpen = (screen: ParentNode) => screen.querySelector('ds-drawer dialog')?.hasAttribute('open') ?? false
    const heading = (screen: ParentNode) => drawerOf(screen).getAttribute('heading')
    const addButton = (screen: ParentNode) => button(screen, '+ Ajouter des bénévoles')
    const row = (screen: ParentNode, id: string) => screen.querySelector<HTMLElement>(`volunteers-view-list [data-key="volunteer:${id}"]`)
    const nameField = (screen: ParentNode) => screen.querySelector<HTMLInputElement>('add-volunteers-drawer input')!
    const settled = () => new Promise<void>(resolve => setTimeout(resolve, 0))
    const withZoe: CrewView = { ...fixtureA, volunteers: [...fixtureA.volunteers, { id: 'zoe', name: 'Zoé' }] }

    function openPanel(view: CrewView = fixtureA) {
      const mounted = mount(view)
      showVolunteersView(mounted.screen)
      addButton(mounted.screen).focus()
      addButton(mounted.screen).click()
      return mounted
    }
    async function addZoe(screen: CrewPlanningScreen) {
      nameField(screen).value = 'Zoé'
      button(drawerOf(screen), 'Ajouter').click()
      await settled()
    }

    it('opens from the header of Bénévoles, with the focus in the name', () => {
      const { screen } = openPanel()
      const add = addButton(screen)
      expect([add.dataset.key, add.className]).toEqual(['add-volunteer', 'ds-button ds-button--secondary'])
      expect(add.closest('.ds-section__actions')).toBe(button(screen, '+ Nouveau poste').closest('.ds-section__actions'))
      expect(heading(screen)).toBe('Ajouter des bénévoles')
      expect(isOpen(screen)).toBe(true)
      expect(screen.querySelector('.ds-drawer__body > add-volunteers-drawer')).not.toBeNull()
      expect(document.activeElement).toBe(nameField(screen))
    })

    it('is the way in when there is nobody yet', () => {
      const { screen } = openPanel({ ...fixtureA, volunteers: [], schedule: null })
      expect(screen.querySelector('volunteers-view-list')!.textContent).toBe("Aucun bénévole pour l'instant.")
      expect(isOpen(screen)).toBe(true)
    })

    it('sends through the screen, and keeps the typed text after closing; the focus goes back to the button', () => {
      const { screen, send } = openPanel()
      nameField(screen).value = 'Zoé'
      button(drawerOf(screen), 'Ajouter').click()
      expect(send).toHaveBeenCalledWith('CreateVolunteer', { name: 'Zoé' })
      nameField(screen).value = 'An'
      screen.view = { ...fixtureA }
      drawerOf(screen).close()
      expect(document.activeElement).toBe(addButton(screen))
      screen.view = { ...fixtureA }
      addButton(screen).click()
      expect(nameField(screen).value).toBe('An')
    })

    it('« Voir la fiche » shows the sheet in the same drawer; closing gives the focus to the row', async () => {
      const { screen } = openPanel()
      const drawer = drawerOf(screen)
      await addZoe(screen)
      screen.view = withZoe
      lastToast(screen).onAction!()
      await settled()
      expect(screen.querySelectorAll('ds-drawer')).toHaveLength(1)
      expect(drawerOf(screen)).toBe(drawer)
      expect(isOpen(screen)).toBe(true)
      expect(heading(screen)).toBe('Zoé')
      expect([...screen.querySelector('.ds-drawer__body')!.children].map(c => c.localName)).toEqual(['volunteer-drawer'])
      drawer.close()
      expect(document.activeElement).toBe(row(screen, 'zoe'))
    })

    it('« Voir la fiche » clicked before the state: the sheet opens when the person arrives', async () => {
      const { screen } = openPanel()
      await addZoe(screen)
      lastToast(screen).onAction!()
      expect(heading(screen)).toBe('Ajouter des bénévoles')
      screen.view = withZoe
      expect(heading(screen)).toBe('Zoé')
    })

    describe('« Voir la fiche » clicked before the state, then something else', () => {
      /** Zoé added, her sheet asked, her state not there yet. */
      async function askTooSoon() {
        const mounted = openPanel()
        await addZoe(mounted.screen)
        lastToast(mounted.screen).onAction!()
        return mounted.screen
      }

      it('a post being typed is not replaced by the sheet', async () => {
        const { screen } = openPanel()
        await addZoe(screen)
        drawerOf(screen).close()
        lastToast(screen).onAction!()
        showVue(screen, 'posts')
        button(screen, '+ Nouveau poste').click()
        const name = screen.querySelector<HTMLInputElement>('post-drawer input')!
        name.focus()
        name.value = 'Buvette'
        screen.view = withZoe
        expect(heading(screen)).toBe('Nouveau poste')
        expect(screen.querySelector('post-drawer input')).toBe(name)
        expect(name.value).toBe('Buvette')
        expect(document.activeElement).toBe(name)
        drawerOf(screen).close()
        screen.view = { ...withZoe }
        expect(isOpen(screen)).toBe(false)
      })

      it('nor is the assign panel, nor the sheet of someone else', async () => {
        for (const [vue, opener, panel] of [
          ['posts', '[data-key="assign:bar-sam-18"]', 'assign-drawer'],
          ['volunteers', '[data-key="volunteer:karim"]', 'volunteer-drawer'],
        ] as const) {
          document.body.replaceChildren()
          const { screen } = openPanel()
          await addZoe(screen)
          drawerOf(screen).close()
          lastToast(screen).onAction!()
          showVue(screen, vue)
          screen.querySelector<HTMLElement>(opener)!.click()
          const before = heading(screen)
          expect(before).not.toBe('Zoé')
          screen.view = withZoe
          expect(heading(screen)).toBe(before)
          expect(screen.querySelector(panel)).not.toBeNull()
        }
      })

      it('closing the panel shown since drops it: nothing opens by itself', async () => {
        const screen = await askTooSoon()
        drawerOf(screen).close()
        screen.view = withZoe
        expect(isOpen(screen)).toBe(false)
      })

      it('asked with no panel open, the sheet still opens when the person arrives', async () => {
        const { screen } = openPanel()
        await addZoe(screen)
        drawerOf(screen).close()
        lastToast(screen).onAction!()
        screen.view = { ...fixtureA }
        expect(isOpen(screen)).toBe(false)
        screen.view = withZoe
        expect(heading(screen)).toBe('Zoé')
        expect(isOpen(screen)).toBe(true)
      })

      it('asked again after being dropped, it works', async () => {
        const screen = await askTooSoon()
        drawerOf(screen).close()
        lastToast(screen).onAction!()
        screen.view = withZoe
        expect(heading(screen)).toBe('Zoé')
      })
    })

    it('« Voir la fiche » after closing, from another view: the sheet opens, then the focus goes to that view', async () => {
      const { screen } = openPanel()
      await addZoe(screen)
      screen.view = withZoe
      drawerOf(screen).close()
      showVue(screen, 'posts')
      lastToast(screen).onAction!()
      expect(isOpen(screen)).toBe(true)
      expect(heading(screen)).toBe('Zoé')
      drawerOf(screen).close()
      expect(document.activeElement).toBe(button(screen, '+ Nouveau poste'))
    })

    it('« Voir la fiche » over the sheet of someone else shows the right name in the field', async () => {
      const { screen, send } = openPanel()
      await addZoe(screen)
      screen.view = withZoe
      drawerOf(screen).close()
      row(screen, 'karim')!.click()
      screen.querySelector<HTMLInputElement>('volunteer-drawer input')!.focus()
      lastToast(screen).onAction!()
      expect(screen.querySelector<HTMLInputElement>('volunteer-drawer input')!.value).toBe('Zoé')
      expect(send).toHaveBeenCalledTimes(1)
    })

    it('« Voir la fiche » opens nothing in read-only, nor for someone deleted since', async () => {
      const { screen } = openPanel()
      await addZoe(screen)
      screen.view = withZoe
      drawerOf(screen).close()
      screen.readonly = true
      lastToast(screen).onAction!()
      expect(isOpen(screen)).toBe(false)
      screen.readonly = false
      screen.view = { ...fixtureA }
      lastToast(screen).onAction!()
      expect(isOpen(screen)).toBe(false)
    })

    it('says in the panel that an addition waits for the connection', () => {
      const { screen } = openPanel()
      const text = () => screen.querySelector('add-volunteers-drawer')!.textContent
      screen.send = () => new Promise(() => {})
      screen.online = false
      expect(text()).not.toContain('Hors ligne')
      nameField(screen).value = 'Zoé'
      button(drawerOf(screen), 'Ajouter').click()
      expect(text()).toContain('Hors ligne : 1 ajout en attente')
      screen.online = true
      expect(text()).not.toContain('Hors ligne')
    })

    it('a refusal that arrives after closing is said in a toast', async () => {
      const { screen } = openPanel()
      let refuse!: (err: Error) => void
      screen.send = () => new Promise((_, reject) => { refuse = reject })
      nameField(screen).value = 'Zoé'
      button(drawerOf(screen), 'Ajouter').click()
      drawerOf(screen).close()
      refuse(new Error('Un bénévole avec le nom "Zoé" existe déjà.'))
      await settled()
      expect(lastToast(screen)).toEqual({
        message: 'Zoé n\'a pas été ajouté·e : un bénévole avec le nom "Zoé" existe déjà.', waitForAction: true,
      })
      addButton(screen).click()
      expect(nameField(screen).value).toBe('Zoé')
    })

    it('never gives the focus to a hidden « + Ajouter des bénévoles »', () => {
      const { screen } = mount()
      showVolunteersView(screen)
      row(screen, 'karim')!.click()
      const focused = vi.spyOn(addButton(screen), 'focus')
      screen.readonly = true
      drawerOf(screen).close()
      expect(focused).not.toHaveBeenCalled()
    })

    it('has no axe violation, no style attribute', async () => {
      const { screen } = openPanel()
      const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
      expect(res.violations).toEqual([])
      expect(screen.querySelectorAll('[style]')).toHaveLength(0)
    })
  })

  describe('déroulé and statistiques', () => {
    const drawerOf = (screen: ParentNode) => screen.querySelector('ds-drawer') as HTMLElement & { close(): void }
    const showDeroule = (screen: ParentNode) => {
      const vue = screen.querySelectorAll('ds-segmented')[1]
      const b = [...vue.querySelectorAll('button')].find(x => x.value === 'deroule')!
      b.click()
    }
    const derouleRow = (screen: ParentNode, slotId: string) =>
      screen.querySelector<HTMLButtonElement>(`deroule-view [data-key="deroule:${slotId}"]`)

    it('fills the Déroulé view with the shared filters (À compléter by default for admin)', () => {
      const { screen } = mount()
      showDeroule(screen)
      expect(screen.querySelector('deroule-view')).not.toBeNull()
      expect(derouleRow(screen, 'bar-sam-18')).not.toBeNull()
      expect(derouleRow(screen, 'accueil-sam')).toBeNull() // complete, hidden by todoOnly
      chip(screen, 'Samedi').click()
      expect([...screen.querySelectorAll('deroule-view h3')].map(h => h.textContent)).toEqual(['Samedi 4 juillet'])
    })

    it('read-only: the Déroulé rows are static', () => {
      const { screen } = mount(fixtureA, true)
      showDeroule(screen)
      expect(screen.querySelector('deroule-view button')).toBeNull()
      expect(screen.querySelector('deroule-view [data-key="deroule:accueil-sam"]')!.tagName).toBe('DIV')
    })

    it('opens the assign drawer from a Déroulé row, and gives the focus back to it', () => {
      const { screen, send } = mount()
      showDeroule(screen)
      derouleRow(screen, 'bar-sam-18')!.click()
      expect(drawerOf(screen).getAttribute('heading')).toBe('Affecter : Bar 18:00–20:00')
      drawerOf(screen).querySelector<HTMLButtonElement>('[aria-label="Affecter Tom"]')!.click()
      expect(send).toHaveBeenCalledWith('AssignVolunteer', { volunteerId: 'tom', slotId: 'bar-sam-18' })
      screen.view = { ...fixtureA }
      drawerOf(screen).close()
      expect(document.activeElement).toBe(derouleRow(screen, 'bar-sam-18'))
    })

    it('falls back to the first day heading when the row left the Déroulé', () => {
      const { screen } = mount()
      showDeroule(screen)
      derouleRow(screen, 'bar-sam-18')!.click()
      const full: CrewView = {
        ...fixtureA,
        schedule: { ...fixtureA.schedule!, assignments: [...fixtureA.schedule!.assignments,
          { id: 'n1', volunteerId: 'tom', slotId: 'bar-sam-18' }, { id: 'n2', volunteerId: 'ines', slotId: 'bar-sam-18' }] },
      }
      screen.view = full
      expect(derouleRow(screen, 'bar-sam-18')).toBeNull()
      drawerOf(screen).close()
      expect(document.activeElement).toBe(screen.querySelector('deroule-view h3'))
    })

    it('shows the statistics under « Statistiques »', () => {
      const { screen } = mount()
      const crew = screen.querySelectorAll('ds-segmented')[0]
      ;[...crew.querySelectorAll('button')].find(x => x.value === 'stats')!.click()
      const stats = screen.querySelector('crew-stats-view')!
      expect(stats.closest('[hidden]')).toBeNull()
      expect(stats.querySelector('li')!.textContent).toContain('Karim')
      screen.view = { ...fixtureA, volunteers: [{ id: 'zed', name: 'Zed' }], schedule: null }
      expect(stats.textContent).toContain('Zed')
    })

    it('has no axe violation on the Déroulé view', async () => {
      const { screen } = mount()
      showDeroule(screen)
      const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
      expect(res.violations).toEqual([])
    })
  })
})

describe('CrewPlanningScreen: counts, announcement, empty results', () => {
  const title = (screen: ParentNode) => screen.querySelector('#planning-vue-title')!.textContent
  const announced = (screen: ParentNode) => screen.querySelector('section > [role="status"]')!
  const searchField = (screen: ParentNode) => screen.querySelector<HTMLInputElement>('planning-filters-bar input[type="search"]')!
  const search = (screen: ParentNode, text: string) => {
    searchField(screen).value = text
    searchField(screen).dispatchEvent(new Event('input', { bubbles: true }))
  }
  const todoChip = (screen: ParentNode) => screen.querySelector<HTMLButtonElement>('.ds-chip--warning')!

  it('counts in the title what is shown, out of how many once something is hidden', () => {
    const { screen } = mount()
    expect(title(screen)).toBe('Postes (3 sur 5)')
    todoChip(screen).click()
    expect(title(screen)).toBe('Postes (5)')
    showVue(screen, 'volunteers')
    expect(title(screen)).toBe('Bénévoles (6)')
    search(screen, 'léa')
    expect(title(screen)).toBe('Bénévoles (1 sur 6)')
    showVue(screen, 'deroule')
    expect(title(screen)).toBe('Déroulé')
  })

  it('keeps the count in its own brick, so that its length never moves the button beside the title', () => {
    const { screen } = mount()
    const heading = screen.querySelector('#planning-vue-title')!
    const count = () => heading.querySelector(':scope > .ds-section__count')?.textContent
    expect(count()).toBe('(3 sur 5)')
    todoChip(screen).click()
    expect(count()).toBe('(5)')
    expect(heading.closest('.ds-section__heading')!.nextElementSibling!.contains(button(screen, '+ Nouveau poste'))).toBe(true)
    showVue(screen, 'deroule')
    expect(count()).toBeUndefined()
  })

  it('leaves a post being deleted out of the total', () => {
    const { screen } = mount(fixtureA)
    todoChip(screen).click()
    button(screen, 'Modifier').click()
    button(screen.querySelector('post-drawer')!, 'Supprimer le poste').click()
    expect(title(screen)).toBe('Postes (4)')
    search(screen, 'bar')
    expect(title(screen)).toBe('Postes (1 sur 4)')
  })

  it('announces the count after a search or filter change, in one permanent region', () => {
    const { screen } = mount()
    const region = announced(screen)
    expect(region.textContent).toBe('')
    todoChip(screen).click()
    expect(region.textContent).toBe('5 postes')
    todoChip(screen).click()
    expect(region.textContent).toBe('3 postes sur 5')
    search(screen, 'zzz')
    expect(region.textContent).toBe('Aucun résultat')
    showVue(screen, 'volunteers')
    search(screen, 'léa')
    expect(region.textContent).toBe('1 bénévole sur 6')
    showVue(screen, 'deroule')
    search(screen, '')
    expect(region.textContent).toBe('5 créneaux')
    chip(screen, 'Dimanche').click()
    expect(region.textContent).toBe('1 créneau')
    expect(announced(screen)).toBe(region)
  })

  it('announces nothing for a new state, another view or another order', () => {
    const { screen } = mount()
    const region = announced(screen)
    showVue(screen, 'volunteers')
    search(screen, 'léa')
    screen.view = { ...fixtureA, volunteers: [...fixtureA.volunteers, { id: 'lea2', name: 'Léa B.' }] }
    expect(title(screen)).toBe('Bénévoles (2 sur 7)')
    expect(region.textContent).toBe('1 bénévole sur 6')
    choose(screen, 'conflicts')
    expect(region.textContent).toBe('1 bénévole sur 6')
    // Another view: nothing is said, and the count of the previous one is not left behind.
    showVue(screen, 'posts')
    expect(region.textContent).toBe('')
  })

  it('offers to clear what hides everything', () => {
    const { screen } = mount()
    for (const vue of ['posts', 'deroule'] as const) {
      showVue(screen, vue)
      if (todoChip(screen).getAttribute('aria-pressed') === 'false') todoChip(screen).click()
      chip(screen, 'Samedi').click()
      search(screen, 'zzz')
      expect(screen.textContent).toContain('Aucun créneau ne correspond aux filtres.')
      button(screen, 'Effacer les filtres').click()
      expect(screen.textContent).not.toContain('Aucun créneau ne correspond aux filtres.')
      expect([...screen.querySelectorAll('.ds-chip[aria-pressed="true"]')]).toEqual([])
      expect(searchField(screen).value).toBe('')
      expect(document.activeElement).toBe(searchField(screen))
      expect(announced(screen).textContent).toBe(vue === 'posts' ? '5 postes' : '8 créneaux')
    }
  })

  it('clears only the search in Bénévoles: the filters of the other views, not shown there, stay', () => {
    const { screen } = mount()
    chip(screen, 'Samedi').click()
    showVue(screen, 'volunteers')
    search(screen, 'zzz')
    expect(screen.textContent).toContain('Aucun bénévole ne correspond à la recherche.')
    button(screen, 'Effacer la recherche').click()
    expect(screen.querySelectorAll('[data-key^="volunteer:"]')).toHaveLength(6)
    expect(document.activeElement).toBe(searchField(screen))
    showVue(screen, 'posts')
    expect([...screen.querySelectorAll('.ds-chip[aria-pressed="true"]')]).toHaveLength(2)
  })

  it('keeps the focus on the clear button when a new state arrives', () => {
    const { screen } = mount()
    search(screen, 'zzz')
    for (const [vue, label] of [['posts', 'Effacer les filtres'], ['volunteers', 'Effacer la recherche'], ['deroule', 'Effacer les filtres']] as const) {
      showVue(screen, vue)
      button(screen, label).focus()
      screen.view = { ...fixtureA }
      expect(document.activeElement).toBe(button(screen, label))
    }
  })

  it('moves the focus to Rechercher, silently, when a new state brings a row back in place of the clear button', () => {
    const added: CrewView = {
      ...fixtureA,
      posts: [...fixtureA.posts, { ...fixtureA.posts[0]!, id: 'new', name: 'Nouveau', slots: fixtureA.posts[0]!.slots.map(s => ({ ...s, id: `new-${s.id}`, postId: 'new' })) }],
      volunteers: [...fixtureA.volunteers, { id: 'new', name: 'Nouveau' }],
    }
    for (const [vue, label] of [['posts', 'Effacer les filtres'], ['volunteers', 'Effacer la recherche'], ['deroule', 'Effacer les filtres']] as const) {
      const { screen } = mount()
      showVue(screen, vue)
      search(screen, 'nouveau')
      button(screen, label).focus()
      screen.view = added
      expect(shownButtons(screen), vue).not.toContain(label)
      expect(document.activeElement, vue).toBe(searchField(screen))
      expect(searchField(screen).value).toBe('nouveau')
      expect(announced(screen).textContent).toBe('Aucun résultat')
      document.body.replaceChildren()
    }
  })

  it('leaves the focus where it is when a row comes back and the clear button did not have it', () => {
    const { screen } = mount()
    showVue(screen, 'volunteers')
    search(screen, 'nouveau')
    const sort = trigger(screen)
    sort.focus()
    screen.view = { ...fixtureA, volunteers: [...fixtureA.volunteers, { id: 'new', name: 'Nouveau' }] }
    expect(document.activeElement).toBe(sort)
  })

  it('a list with nothing in it has nothing to clear', () => {
    const { screen } = mount({ ...fixtureA, posts: [], volunteers: [], schedule: null })
    search(screen, 'zzz')
    for (const [vue, text] of [['posts', "Aucun poste pour l'instant."], ['volunteers', "Aucun bénévole pour l'instant."], ['deroule', "Aucun créneau pour l'instant."]] as const) {
      showVue(screen, vue)
      expect(screen.textContent).toContain(text)
      expect(shownButtons(screen).filter(b => b.startsWith('Effacer'))).toEqual([])
    }
  })

  describe('every slot is filled', () => {
    const only = (...ids: string[]): CrewView => ({ ...fixtureA, posts: fixtureA.posts.filter(p => ids.includes(p.id)) })
    const filled = only('accueil', 'cuisine')
    const ALL_FILLED = 'Tous les créneaux sont complets.'
    const NO_MATCH = 'Aucun créneau ne correspond aux filtres.'
    const cases = [['posts', 'Voir tous les postes', '2 postes'], ['deroule', 'Voir tous les créneaux', '3 créneaux']] as const

    it.each(cases)('says so in %s; the button turns « À compléter » off, the focus goes to the search', (vue, label, count) => {
      const { screen } = mount(filled)
      showVue(screen, vue)
      expect(screen.textContent).toContain(ALL_FILLED)
      expect(screen.textContent).not.toContain(NO_MATCH)
      expect(shownButtons(screen)).not.toContain('Effacer les filtres')
      button(screen, label).click()
      expect(todoChip(screen).getAttribute('aria-pressed')).toBe('false')
      expect(screen.textContent).not.toContain(ALL_FILLED)
      expect(document.activeElement).toBe(searchField(screen))
      expect(announced(screen).textContent).toBe(count)
      todoChip(screen).click()
      expect(screen.querySelector('posts-view-list, deroule-view')!.textContent).toContain(ALL_FILLED)
      expect(announced(screen).textContent).toBe(ALL_FILLED)
    })

    it.each(cases)('with a day or a search as well, %s speaks of the filters', vue => {
      const { screen } = mount(filled)
      showVue(screen, vue)
      search(screen, 'zzz')
      expect(screen.textContent).toContain(NO_MATCH)
      expect(screen.textContent).not.toContain(ALL_FILLED)
      search(screen, '')
      expect(screen.textContent).toContain(ALL_FILLED)
      chip(screen, 'Samedi').click()
      expect(screen.textContent).toContain(NO_MATCH)
      expect(screen.textContent).not.toContain(ALL_FILLED)
    })

    it('stands above the posts without slot, still listed', () => {
      const { screen } = mount(only('accueil', 'cuisine', 'parking'))
      const list = screen.querySelector('posts-view-list')!
      expect(list.children).toHaveLength(2)
      expect(list.firstElementChild!.textContent).toContain(ALL_FILLED)
      expect(list.lastElementChild!.querySelector('h3')!.textContent).toBe('Parking')
      expect(title(screen)).toBe('Postes (1 sur 3)')
      todoChip(screen).click()
      todoChip(screen).click()
      expect(announced(screen).textContent).toBe(ALL_FILLED)
      button(screen, 'Voir tous les postes').click()
      expect([...list.querySelectorAll('h3')].map(h => h.textContent)).toEqual(['Accueil', 'Cuisine', 'Parking'])
    })

    it('says nothing of the kind while there is no slot, or one to fill', () => {
      for (const view of [only('parking'), fixtureA]) {
        const { screen } = mount(view)
        for (const vue of ['posts', 'deroule'] as const) {
          showVue(screen, vue)
          expect(screen.textContent).not.toContain(ALL_FILLED)
        }
        document.body.replaceChildren()
      }
    })

    it('has no axe violation', async () => {
      mount(only('accueil', 'parking'))
      const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
      expect(res.violations).toEqual([])
    })
  })

  it('has no axe violation without any result', async () => {
    const { screen } = mount()
    search(screen, 'zzz')
    const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.violations).toEqual([])
    expect(screen.querySelectorAll('[style]')).toHaveLength(0)
  })
})

describe('CrewPlanningScreen: a new post whose panel closes before the answer', () => {
  const settled = () => new Promise<void>(resolve => setTimeout(resolve, 0))
  const post = (id: string, name: string, minVolunteers = 1, location = '') => ({ id, name, minVolunteers, location, slots: [] })
  const withPosts = (...posts: CrewView['posts'][number][]): CrewView => ({ ...fixtureA, posts: [...fixtureA.posts, ...posts] })
  const input = (screen: ParentNode, label: string) => {
    const lab = [...screen.querySelectorAll<HTMLLabelElement>('post-drawer label')].find(l => l.textContent === label)!
    return screen.querySelector<HTMLInputElement>(`#${lab.htmlFor}`)!
  }
  const type = (field: HTMLInputElement, value: string) => {
    field.focus()
    field.value = value
    field.dispatchEvent(new Event('input', { bubbles: true }))
  }
  const enter = (field: HTMLInputElement) => field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  const close = async (screen: ParentNode) => {
    ;(screen.querySelector('ds-drawer') as HTMLElement & { close(): void }).close()
    await settled()
  }

  /** The panel of a new post « Buvette », sent and not answered yet. */
  function creating(view: CrewView = fixtureA) {
    const { screen } = mount(view)
    const creations: Array<{ resolve: (answer?: unknown) => void; reject: (err: Error) => void }> = []
    const send = vi.fn((action: string, _payload: unknown) => action === 'CreatePost'
      ? new Promise<unknown>((resolve, reject) => creations.push({ resolve: (answer = {}) => resolve(answer), reject }))
      : Promise.resolve({}))
    screen.send = send
    const create = (name: string) => {
      button(screen, '+ Nouveau poste').click()
      type(input(screen, 'Nom'), name)
      enter(input(screen, 'Nom'))
    }
    create('Buvette')
    /** The server's order: its agreement, then the state holding the post. */
    const agree = async (state: CrewView, i = 0, answer?: unknown) => {
      creations[i]!.resolve(answer)
      await settled()
      screen.view = state
    }
    const sent = () => send.mock.calls.filter(([action]) => action !== 'CreatePost')
    return { screen, send, creations, create, agree, sent }
  }

  it('saves the name, the minimum and the place typed since, once the post is there', async () => {
    const { screen, agree, sent } = creating()
    type(input(screen, 'Nom'), 'Buvette nord')
    type(input(screen, 'Minimum'), '4')
    expect(input(screen, 'Lieu').disabled).toBe(false)
    type(input(screen, 'Lieu'), ' Grande tente ')
    await close(screen)
    expect(sent()).toEqual([])
    await agree(withPosts(post('new', 'Buvette')))
    const expected = [
      ['UpdatePostName', { postId: 'new', name: 'Buvette nord' }],
      ['UpdatePostMinVolunteers', { postId: 'new', minVolunteers: 4 }],
      ['UpdatePostLocation', { postId: 'new', location: 'Grande tente' }],
    ]
    expect(sent()).toEqual(expected)
    screen.view = withPosts(post('new', 'Buvette'))
    expect(sent()).toEqual(expected)
  })

  it('offline, says in the panel what a reload would lose, until the connection is back', () => {
    const { screen, create } = creating()
    const said = () => screen.querySelector('post-drawer [role="status"]')!.textContent
    expect(said()).toBe('')
    screen.online = false
    expect(said()).toBe('Hors ligne : le poste « Buvette » sera créé au retour de la connexion. '
      + "Ce que tu changes d'ici là (nom, minimum, lieu) sera perdu si tu recharges ou quittes la page.")
    screen.online = true
    expect(said()).toBe('')
    // Offline before the creation, and in a panel built by then: nothing to say until a name is sent.
    screen.online = false
    screen.querySelector<HTMLElement>('[data-key="post:bar"]')!.click()
    expect(said()).toBe('')
    button(screen, '+ Nouveau poste').click()
    expect(said()).toBe('')
    create('Vestiaire')
    expect(said()).toContain('le poste « Vestiaire » sera créé')
  })

  it('offline before the panel was ever opened, says it too; a refusal takes it away', async () => {
    const { screen } = mount()
    screen.online = false
    let refuse!: (err: Error) => void
    screen.send = () => new Promise((_, reject) => { refuse = reject })
    button(screen, '+ Nouveau poste').click()
    type(input(screen, 'Nom'), 'Buvette')
    enter(input(screen, 'Nom'))
    const status = screen.querySelector('post-drawer [role="status"]')!
    expect(status.textContent).toContain('Hors ligne')
    refuse(new Error('boom'))
    await settled()
    expect(status.textContent).toBe('')
  })

  it('sends nothing more when nothing changed since', async () => {
    const { screen, agree, sent } = creating()
    await close(screen)
    await agree(withPosts(post('new', 'Buvette')))
    expect(sent()).toEqual([])
  })

  it('saves the place typed before the answer in the open panel too', async () => {
    const { screen, agree, sent } = creating()
    type(input(screen, 'Lieu'), 'Nord')
    input(screen, 'Minimum').focus()
    await agree(withPosts(post('new', 'Buvette')))
    expect(sent()).toEqual([['UpdatePostLocation', { postId: 'new', location: 'Nord' }]])
    expect(input(screen, 'Lieu').value).toBe('Nord')
  })

  it('saves them on the created post, not on the one opened since', async () => {
    const { screen, agree, sent } = creating()
    type(input(screen, 'Minimum'), '4')
    await close(screen)
    screen.querySelector<HTMLElement>('[data-key="post:bar"]')!.click()
    await agree(withPosts(post('new', 'Buvette')))
    expect(sent()).toEqual([['UpdatePostMinVolunteers', { postId: 'new', minVolunteers: 4 }]])
    expect(input(screen, 'Nom').value).toBe('Bar')
    expect(input(screen, 'Minimum').value).toBe('3')
    expect(screen.querySelector('ds-drawer')!.getAttribute('heading')).toBe('Bar')
  })

  it('keeps two new posts apart', async () => {
    const { screen, create, agree, sent } = creating()
    type(input(screen, 'Minimum'), '4')
    await close(screen)
    create('Vestiaire')
    type(input(screen, 'Minimum'), '2')
    await agree(withPosts(post('new', 'Buvette')))
    expect(sent()).toEqual([['UpdatePostMinVolunteers', { postId: 'new', minVolunteers: 4 }]])
    expect(input(screen, 'Nom').value).toBe('Vestiaire')
    expect(screen.querySelector('ds-drawer')!.getAttribute('heading')).toBe('Nouveau poste')
    input(screen, 'Nom').focus()
    await agree(withPosts(post('new', 'Buvette', 4), post('new-2', 'Vestiaire')), 1)
    expect(sent().slice(1)).toEqual([['UpdatePostMinVolunteers', { postId: 'new-2', minVolunteers: 2 }]])
    expect(screen.querySelector('ds-drawer')!.getAttribute('heading')).toBe('Vestiaire')
  })

  describe('never writes to a namesake', () => {
    it('that was there before', async () => {
      const { screen, agree, sent } = creating(withPosts(post('old', 'Buvette')))
      type(input(screen, 'Minimum'), '4')
      await close(screen)
      screen.view = withPosts(post('old', 'Buvette'))
      expect(sent()).toEqual([])
      await agree(withPosts(post('old', 'Buvette'), post('new', 'Buvette')))
      expect(sent()).toEqual([['UpdatePostMinVolunteers', { postId: 'new', minVolunteers: 4 }]])
    })

    it('that someone else created while this one was waiting (offline)', async () => {
      const { screen, agree, sent } = creating()
      type(input(screen, 'Minimum'), '4')
      await close(screen)
      screen.view = withPosts(post('other', 'Buvette'))
      await agree(withPosts(post('other', 'Buvette'), post('new', 'Buvette')))
      expect(sent()).toEqual([['UpdatePostMinVolunteers', { postId: 'new', minVolunteers: 4 }]])
    })

    it('hidden by its deletion, then restored', async () => {
      const { screen, create, creations, sent } = creating(withPosts(post('old', 'Buvette')))
      creations[0]!.reject(new Error('boom'))
      await close(screen)
      chip(screen, 'À compléter 5').click()
      screen.querySelector<HTMLElement>('[data-key="post:old"]')!.click()
      button(screen.querySelector('post-drawer')!, 'Supprimer le poste').click()
      const undo = (screen.toast as ReturnType<typeof vi.fn>).mock.calls.at(-1)![0] as ToastOptions
      create('Buvette')
      type(input(screen, 'Minimum'), '4')
      await close(screen)
      creations[1]!.resolve()
      await settled()
      undo.onAction!()
      undo.onClose!('action')
      screen.view = withPosts(post('old', 'Buvette'))
      expect(sent()).toEqual([])
    })
  })

  it('finds the post in the state already there when the command had run before the connection was lost', async () => {
    const { screen, creations, sent } = creating()
    type(input(screen, 'Minimum'), '4')
    await close(screen)
    screen.view = withPosts(post('new', 'Buvette'))
    expect(sent()).toEqual([])
    creations[0]!.resolve({ duplicate: true })
    await settled()
    expect(sent()).toEqual([['UpdatePostMinVolunteers', { postId: 'new', minVolunteers: 4 }]])
  })

  it('says in a toast that the creation was refused, when the panel is closed only', async () => {
    const { screen, creations, create } = creating()
    await close(screen)
    creations[0]!.reject(new Error('boom'))
    await settled()
    expect(screen.toast).toHaveBeenCalledTimes(1)
    expect(screen.toast).toHaveBeenCalledWith({ message: 'Poste « Buvette » non créé : action impossible.', waitForAction: true })
    create('Vestiaire')
    creations[1]!.reject(new Error('boom'))
    await settled()
    expect(screen.toast).toHaveBeenCalledTimes(1)
    expect(input(screen, 'Nom').closest('.ds-field')!.textContent).toContain('Action impossible.')
  })

  describe('a new post blocked by its minimum, then the panel closed', () => {
    async function closedWith(min: string) {
      const { screen } = mount()
      const send = vi.fn().mockResolvedValue({})
      screen.send = send
      button(screen, '+ Nouveau poste').click()
      type(input(screen, 'Minimum'), '')
      type(input(screen, 'Nom'), 'Buvette')
      enter(input(screen, 'Nom'))
      type(input(screen, 'Minimum'), min)
      await close(screen)
      return { screen, send }
    }

    it('creates it when the minimum was corrected', async () => {
      const { screen, send } = await closedWith('2')
      expect(send.mock.calls).toEqual([['CreatePost', { name: 'Buvette', minVolunteers: 2 }]])
      button(screen, '+ Nouveau poste').click()
      expect(send).toHaveBeenCalledTimes(1)
    })

    it('says that it was not created when the minimum is still refused, once', async () => {
      const { screen, send } = await closedWith('0')
      button(screen, '+ Nouveau poste').click()
      expect(send).not.toHaveBeenCalled()
      expect(screen.toast).toHaveBeenCalledTimes(1)
      expect(screen.toast).toHaveBeenCalledWith({
        message: "Poste « Buvette » non créé : le minimum doit être un nombre entier d'au moins 1.", waitForAction: true,
      })
    })
  })

  it('leaves « forbidden » to the shell', async () => {
    const { screen, creations } = creating()
    await close(screen)
    creations[0]!.reject(new Error('forbidden'))
    await settled()
    expect(screen.toast).not.toHaveBeenCalled()
  })

  it('says which values could not be saved after closing', async () => {
    const { screen, send, agree } = creating()
    type(input(screen, 'Minimum'), '0')
    type(input(screen, 'Lieu'), 'x'.repeat(121))
    await close(screen)
    await agree(withPosts(post('new', 'Buvette')))
    expect(send).toHaveBeenCalledTimes(1)
    expect((screen.toast as ReturnType<typeof vi.fn>).mock.calls.map(([o]) => o)).toEqual([
      // In one toast: a second one would replace the first before it can be read.
      {
        message: "Minimum de « Buvette » non enregistré : le minimum doit être un nombre entier d'au moins 1."
          + ' Lieu de « Buvette » non enregistré : le lieu ne doit pas dépasser 120 caractères.',
        waitForAction: true,
      },
    ])
  })

  it('says it too when the server refuses the value', async () => {
    const { screen, send, agree } = creating()
    type(input(screen, 'Minimum'), '4')
    await close(screen)
    send.mockRejectedValueOnce(new Error('Post not found: new'))
    await agree(withPosts(post('new', 'Buvette')))
    await settled()
    expect(screen.toast).toHaveBeenCalledWith({ message: "Minimum de « Buvette » non enregistré : cet élément n'existe plus.", waitForAction: true })
  })
})

describe('CrewPlanningScreen: a pending « Annuler » and the toasts that follow it', () => {
  const settled = () => new Promise<void>(resolve => setTimeout(resolve, 0))
  const shownToast = (toaster: ParentNode) => toaster.querySelector('.ds-toast__message')?.textContent
  const pressToast = (toaster: ParentNode, label: string) =>
    [...toaster.querySelectorAll<HTMLButtonElement>('.ds-toast button')].find(b => b.textContent === label || b.querySelector(`[label="${label}"]`))!.click()

  /** The real toaster, with « Bar » deleted and its « Annuler » still open. */
  function deletionPending() {
    const mounted = mount()
    const toaster = document.createElement('ds-toaster')
    document.body.append(toaster)
    mounted.screen.toast = o => toaster.show(o)
    mounted.screen.querySelector<HTMLElement>('[data-key="post:bar"]')!.click()
    button(mounted.screen.querySelector('post-drawer')!, 'Supprimer le poste').click()
    return { ...mounted, region: document }
  }
  const actions = (send: ReturnType<typeof vi.fn>) => send.mock.calls.map(([action]) => action)

  it('adding someone leaves « Poste supprimé » and its « Annuler » open, then says so', async () => {
    const { screen, send, region } = deletionPending()
    await settled()
    showVolunteersView(screen)
    button(screen, '+ Ajouter des bénévoles').click()
    screen.querySelector<HTMLInputElement>('add-volunteers-drawer input')!.value = 'Zoé'
    button(screen.querySelector('add-volunteers-drawer')!, 'Ajouter').click()
    await settled()
    expect(shownToast(region)).toBe('Poste supprimé')
    expect(actions(send)).toEqual(['CreateVolunteer'])
    pressToast(region, 'Annuler')
    expect(shownToast(region)).toBe('Zoé ajouté·e')
    expect(actions(send)).toEqual(['CreateVolunteer'])
  })

  it('assigning then removing someone leaves it open too', async () => {
    const { screen, send, region } = deletionPending()
    await settled()
    screen.querySelector<HTMLElement>('[data-key="assign:montage-ven-am"]')!.click()
    screen.querySelector<HTMLElement>('assign-drawer [data-key^="assign:"]')!.click()
    await settled()
    expect(shownToast(region)).toBe('Poste supprimé')
    screen.querySelector<HTMLElement>('assign-drawer [data-key="remove:tom"]')!.click()
    await settled()
    expect(shownToast(region)).toBe('Poste supprimé')
    expect(actions(send)).toEqual(['AssignVolunteer', 'UnassignVolunteer'])
    pressToast(region, 'Fermer')
    expect(actions(send)).toEqual(['AssignVolunteer', 'UnassignVolunteer', 'DeletePost'])
    expect(shownToast(region)).toMatch(/ affecté·e$/)
    pressToast(region, 'Fermer')
    expect(shownToast(region)).toBe('Tom retiré·e')
  })

  it('removing someone by mistake, then assigning someone else: the first « Annuler » is still offered', async () => {
    const { screen, send, region } = deletionPending()
    await settled()
    screen.querySelector<HTMLElement>('[data-key="assign:montage-ven-am"]')!.click()
    screen.querySelector<HTMLElement>('assign-drawer [data-key="remove:tom"]')!.click()
    await settled()
    screen.querySelector<HTMLElement>('assign-drawer [data-key^="assign:"]')!.click()
    await settled()
    pressToast(region, 'Fermer')
    expect(shownToast(region)).toBe('Tom retiré·e')
    pressToast(region, 'Annuler')
    expect(send).toHaveBeenLastCalledWith('AssignVolunteer', { volunteerId: 'tom', slotId: 'montage-ven-am' })
    expect(shownToast(region)).toMatch(/ affecté·e$/)
  })

  it.each([
    ['whole', null, '2 bénévoles ajouté·es'],
    ['in part', 'Deux', '1 sur 2 ajouté·es'],
  ])('a pasted list added %s leaves it open, then says so', async (_, refused, message) => {
    const { screen, send, region } = deletionPending()
    await settled()
    send.mockImplementation((_action, { name }) => name === refused ? Promise.reject(new Error('x')) : Promise.resolve({}))
    showVolunteersView(screen)
    button(screen, '+ Ajouter des bénévoles').click()
    const list = screen.querySelector('bulk-add-volunteers')!
    list.querySelector('textarea')!.value = 'Un\nDeux'
    list.querySelector('textarea')!.dispatchEvent(new Event('input'))
    button(list, 'Ajouter 2 bénévoles').click()
    await settled()
    expect(shownToast(region)).toBe('Poste supprimé')
    expect(actions(send)).toEqual(['CreateVolunteer', 'CreateVolunteer'])
    pressToast(region, 'Annuler')
    expect(shownToast(region)).toBe(message)
    expect(actions(send)).not.toContain('DeletePost')
  })

  it('a refused deletion leaves the « Annuler » of the next one open, then says which one was refused, and why', async () => {
    const { screen, send, region } = deletionPending()
    await settled()
    send.mockRejectedValue(new Error('x'))
    screen.querySelector<HTMLElement>('[data-key="post:montage"]')!.click()
    button(screen.querySelector('post-drawer')!, 'Supprimer le poste').click()
    await settled()
    expect(send.mock.calls).toEqual([['DeletePost', { postId: 'bar' }]])
    expect(shownToast(region)).toMatch(/^Poste supprimé/)
    pressToast(region, 'Annuler')
    expect(shownToast(region)).toBe('Poste « Bar » non supprimé : action impossible.')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('a refused assignment leaves it open, then says why', async () => {
    const { screen, send, region } = deletionPending()
    await settled()
    send.mockRejectedValue(new Error('x'))
    screen.querySelector<HTMLElement>('[data-key="assign:montage-ven-am"]')!.click()
    screen.querySelector<HTMLElement>('assign-drawer [data-key^="assign:"]')!.click()
    await settled()
    expect(shownToast(region)).toBe('Poste supprimé')
    pressToast(region, 'Annuler')
    expect(shownToast(region)).toBe('Action impossible.')
    expect(actions(send)).toEqual(['AssignVolunteer'])
  })

  it('a refused presence leaves it open, then says why', async () => {
    const { screen, send, region } = deletionPending()
    await settled()
    send.mockRejectedValue(new Error('x'))
    showVolunteersView(screen)
    screen.querySelector<HTMLElement>('[data-key="volunteer:tom"]')!.click()
    const dimanche = screen.querySelector('volunteer-drawer ds-segmented[label="Dimanche"]')!
    dimanche.querySelector<HTMLButtonElement>('button[aria-checked="false"]:not([value="range"])')!.click()
    await settled()
    expect(actions(send)).toEqual(['SetVolunteerPresence'])
    expect(shownToast(region)).toBe('Poste supprimé')
    pressToast(region, 'Annuler')
    expect(shownToast(region)).toBe('Action impossible.')
  })
})

describe('CrewPlanningScreen: before the first state', () => {
  const OFFLINE = "Hors ligne. Les données s'afficheront au retour de la connexion."

  function waiting() {
    const screen = document.createElement('crew-planning-screen') as CrewPlanningScreen
    document.body.append(screen)
    const section = screen.querySelector<HTMLElement>('section[aria-labelledby="planning-vue-title"]')!
    const region = [...screen.querySelectorAll('[role="status"]')].find(r => !section.contains(r))!
    return { screen, section, region }
  }

  it('says it is loading, and shows the planning once the state is there', () => {
    const { screen, section, region } = waiting()
    expect(region.textContent).toBe('Chargement…')
    expect(region.closest('[hidden]')).toBeNull()
    expect(section.hidden).toBe(true)
    screen.view = fixtureA
    expect(region.isConnected).toBe(true)
    expect(region.textContent).toBe('')
    expect(section.hidden).toBe(false)
  })

  it('says it is offline, then loading again when the connection is back', () => {
    const { screen, section, region } = waiting()
    screen.online = false
    expect(region.textContent).toBe(OFFLINE)
    expect(section.hidden).toBe(true)
    screen.online = true
    expect(region.textContent).toBe('Chargement…')
  })

  it('keeps the planning shown offline once a state was received', () => {
    const { screen, section, region } = waiting()
    screen.view = fixtureA
    screen.online = false
    expect(region.textContent).toBe('')
    expect(section.hidden).toBe(false)
  })
})

describe('CrewPlanningScreen: « Mes créneaux »', () => {
  const NOON = new Date(2026, 6, 4, 17, 40)

  function mountAs(role: 'admin' | 'staff', id: string, view: CrewView = fixtureMySlots) {
    const screen = document.createElement('crew-planning-screen') as CrewPlanningScreen
    screen.toast = vi.fn()
    screen.readonly = role !== 'admin'
    screen.user = { id, name: 'Léa Martin', role }
    screen.mySlots.now = () => NOON
    screen.view = view
    const main = document.createElement('main')
    main.className = 'ds-page'
    main.append(screen)
    document.body.append(main)
    return screen
  }

  const crewSegmented = (screen: ParentNode) => screen.querySelectorAll('ds-segmented')[0] as HTMLElement
  const options = (screen: ParentNode) => [...crewSegmented(screen).querySelectorAll('button')].map(b => b.textContent?.trim())
  const mine = (screen: ParentNode) => screen.querySelector('my-slots-screen') as HTMLElement

  it('lands the staff on « Mes créneaux » when the user is set after attach, before any view (as wireCrew does)', () => {
    const screen = document.createElement('crew-planning-screen') as CrewPlanningScreen
    screen.toast = vi.fn()
    document.body.append(screen)
    screen.readonly = true
    screen.user = { id: 'u-lea', name: 'Léa Martin', role: 'staff' }
    expect(options(screen)).toEqual(['Mes créneaux', 'Planning', 'Statistiques'])
    expect(crewSegmented(screen).getAttribute('value')).toBe('mine')
    expect(mine(screen).closest('[hidden]')).toBeNull()
    expect(screen.querySelector('posts-view-list')!.closest('[hidden]')).not.toBeNull()
    screen.mySlots.now = () => NOON
    screen.view = fixtureMySlots
    expect(crewSegmented(screen).getAttribute('value')).toBe('mine')
    expect(mine(screen).querySelector('h2')!.textContent).toBe('Bonjour Léa')
  })

  const mineOption = (screen: ParentNode) => [...crewSegmented(screen).querySelectorAll('button')].find(b => b.value === 'mine')!
  const NOT_LINKED = 'Compte non relié à un·e bénévole'

  it('keeps an admin on the Planning before any view', () => {
    const screen = document.createElement('crew-planning-screen') as CrewPlanningScreen
    screen.toast = vi.fn()
    document.body.append(screen)
    screen.user = { id: 'u-lea', name: 'Léa Martin', role: 'admin' }
    expect(options(screen)).toEqual(['Mes créneaux', 'Planning', 'Statistiques'])
    // Unavailable, but nothing says yet that the account has no link.
    expect(mineOption(screen).getAttribute('aria-disabled')).toBe('true')
    expect(mineOption(screen).hasAttribute('title')).toBe(false)
    mineOption(screen).click()
    expect(screen.toast).not.toHaveBeenCalled()
    expect(crewSegmented(screen).getAttribute('value')).toBe('planning')
  })

  it('lands the staff on « Mes créneaux », listed first', () => {
    const screen = mountAs('staff', 'u-lea')
    expect(options(screen)).toEqual(['Mes créneaux', 'Planning', 'Statistiques'])
    expect(crewSegmented(screen).getAttribute('value')).toBe('mine')
    expect(mine(screen).closest('[hidden]')).toBeNull()
    expect(screen.querySelector('posts-view-list')!.closest('[hidden]')).not.toBeNull()
  })

  it('shows the staff « Mes créneaux » even without a volunteer link', () => {
    const screen = mountAs('staff', 'u-nobody')
    expect(options(screen)[0]).toBe('Mes créneaux')
    expect(mine(screen).textContent).toContain("Ton compte n'est pas encore relié")
  })

  it('shows an unlinked admin « Mes créneaux » unavailable, and why: on hover, and in a toast on a click', () => {
    const screen = mountAs('admin', 'u-admin')
    expect(options(screen)).toEqual(['Mes créneaux', 'Planning', 'Statistiques'])
    expect(mineOption(screen).getAttribute('aria-disabled')).toBe('true')
    expect(mineOption(screen).title).toBe(NOT_LINKED)
    mineOption(screen).click()
    expect(screen.toast).toHaveBeenCalledWith({ message: NOT_LINKED, waitForAction: true })
    expect(crewSegmented(screen).getAttribute('value')).toBe('planning')
    expect(mine(screen)).toBeNull()
  })

  it('offers a linked admin « Mes créneaux » but keeps the Planning selected', () => {
    const screen = mountAs('admin', 'u-lea')
    expect(options(screen)).toEqual(['Mes créneaux', 'Planning', 'Statistiques'])
    expect(crewSegmented(screen).getAttribute('value')).toBe('planning')
    expect(mine(screen).closest('[hidden]')).not.toBeNull()
  })

  it('makes « Mes créneaux » available when an admin becomes linked, keeping the selected section and the focus', () => {
    const screen = mountAs('admin', 'u-admin')
    mineOption(screen).focus()
    screen.view = { ...fixtureMySlots, accountLinks: [...fixtureMySlots.accountLinks, { accountId: 'u-admin', volunteerId: 'lea' }] }
    expect(mineOption(screen).hasAttribute('aria-disabled')).toBe(false)
    expect(mineOption(screen).hasAttribute('title')).toBe(false)
    expect(document.activeElement).toBe(mineOption(screen))
    expect(crewSegmented(screen).getAttribute('value')).toBe('planning')
    mineOption(screen).click()
    expect(mine(screen).closest('[hidden]')).toBeNull()
  })

  it('falls back to the Planning when « Mes créneaux » becomes unavailable for an admin', () => {
    const screen = mountAs('admin', 'u-lea')
    ;[...crewSegmented(screen).querySelectorAll('button')].find(b => b.value === 'mine')!.click()
    expect(crewSegmented(screen).getAttribute('value')).toBe('mine')
    screen.view = { ...fixtureMySlots, accountLinks: [] }
    expect(mineOption(screen).getAttribute('aria-disabled')).toBe('true')
    expect(crewSegmented(screen).getAttribute('value')).toBe('planning')
    expect(screen.querySelector('posts-view-list')!.closest('[hidden]')).toBeNull()
  })

  it('keeps the staff on the segmented section they chose when a new view arrives', () => {
    const screen = mountAs('staff', 'u-lea')
    ;[...crewSegmented(screen).querySelectorAll('button')].find(b => b.value === 'stats')!.click()
    screen.view = { ...fixtureMySlots }
    expect(crewSegmented(screen).getAttribute('value')).toBe('stats')
  })

  it('sends « Me retirer » through send (online only), never through the presence sender', async () => {
    const screen = mountAs('staff', 'u-lea')
    const send = vi.fn().mockResolvedValue({})
    const sendPresence = vi.fn().mockResolvedValue({})
    screen.mySlots.send = send
    screen.mySlots.sendPresence = sendPresence
    screen.mySlots.querySelector<HTMLButtonElement>('button[data-action="leave"]')!.click()
    await Promise.resolve()
    expect(send).toHaveBeenCalledWith('LeaveSlot', expect.anything())
    expect(sendPresence).not.toHaveBeenCalled()
  })

  it('makes the slot actions unavailable on connection loss and available again on return', () => {
    const screen = mountAs('staff', 'u-lea')
    const actions = () => [...mine(screen).querySelectorAll<HTMLButtonElement>('button[data-action="leave"], button[data-action="open-slots"]')]
    const unavailable = (b: HTMLButtonElement) => b.getAttribute('aria-disabled') === 'true'
    expect(actions().length).toBeGreaterThan(0)
    expect(actions().some(unavailable)).toBe(false)
    screen.mySlots.online = false
    expect(actions().every(unavailable)).toBe(true)
    expect(mine(screen).textContent).toContain('Hors ligne : reconnecte-toi pour modifier tes créneaux')
    screen.mySlots.online = true
    expect(actions().some(unavailable)).toBe(false)
  })

  it('has no axe violation and no style attribute on « Mes créneaux »', async () => {
    const screen = mountAs('staff', 'u-lea')
    const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.violations).toEqual([])
    expect(screen.querySelectorAll('[style]')).toHaveLength(0)
  })
})

