import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './VolunteersViewList'
import type { VolunteersViewList } from './VolunteersViewList'
import { fixtureA } from '../../../application/planning/fixtureA'
import type { CrewView } from '../../../application/planning/CrewView'
import type { PlanningFilters } from '../../../application/planning/filters'

const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))
const NONE: PlanningFilters = { days: new Set(), todoOnly: false, search: '' }

function mount(view: CrewView = fixtureA, readonly = false, filters: PlanningFilters = NONE, send = vi.fn().mockResolvedValue({})) {
  const list = document.createElement('volunteers-view-list') as VolunteersViewList
  list.send = send
  list.toast = vi.fn()
  list.readonly = readonly
  list.filters = filters
  list.view = view
  const main = document.createElement('main')
  main.append(list)
  document.body.append(main)
  return { list, send }
}

const field = (root: ParentNode) => root.querySelector<HTMLInputElement>('[data-key="add-volunteer"]')!
const addButton = (root: ParentNode) => [...root.querySelectorAll('button')].find(b => b.textContent === 'Ajouter')!

function typeIn(input: HTMLInputElement, value: string) {
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
function enter(input: HTMLInputElement) {
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
}

afterEach(() => document.body.replaceChildren())

describe('VolunteersViewList', () => {
  it('stacks its content with the design-system gap', () => {
    const { list } = mount()
    expect(list.classList.contains('ds-stack')).toBe(true)
    expect(addButton(list).parentElement!.classList.contains('ds-stack')).toBe(true)
  })

  it('lists one button row per volunteer: name, hours and presence', () => {
    const { list } = mount()
    const karim = list.byKey('volunteer:karim')!
    expect(karim.tagName).toBe('BUTTON')
    expect(karim.classList.contains('ds-list__item')).toBe(true)
    expect(karim.querySelector('.ds-list__title')!.textContent).toBe('Karim')
    expect(karim.querySelector('.ds-list__meta')!.textContent).toBe('6 h 30 · Tous les jours')
    expect(list.byKey('volunteer:lea')!.querySelector('.ds-list__meta')!.textContent).toBe('2 h · Sam, Dim 10–18')
  })

  it('marks the rows that open something', () => {
    const { list } = mount()
    expect(list.byKey('volunteer:karim')!.classList.contains('ds-list__item--open')).toBe(true)
    document.body.replaceChildren()
    expect(mount(fixtureA, true).list.querySelector('.ds-list__item--open')).toBeNull()
  })

  it('emits open-volunteer with the id', () => {
    const { list } = mount()
    const heard = vi.fn()
    list.addEventListener('open-volunteer', e => heard((e as CustomEvent).detail))
    list.byKey('volunteer:tom')!.click()
    expect(heard).toHaveBeenCalledWith({ volunteerId: 'tom' })
  })

  it('shows a danger « Conflit » status only for conflicting volunteers', () => {
    const view: CrewView = {
      ...fixtureA,
      schedule: { ...fixtureA.schedule!, assignments: [...fixtureA.schedule!.assignments, { id: 'a9', volunteerId: 'lea', slotId: 'accueil-sam' }] },
    }
    const { list } = mount(view)
    const statuses = [...list.querySelectorAll('ds-status')]
    expect(statuses).toHaveLength(1)
    expect(statuses[0]!.getAttribute('tone')).toBe('danger')
    expect(statuses[0]!.textContent).toContain('Conflit')
    expect(statuses[0]!.closest('li')!.textContent).toContain('Léa')
  })

  it('applies the search filter, with its own empty states', () => {
    const { list } = mount(fixtureA, false, { ...NONE, search: 'kar' })
    expect(list.querySelectorAll('[data-key^="volunteer:"]')).toHaveLength(1)
    list.filters = { ...NONE, search: 'zzz' }
    expect(list.textContent).toContain('Aucun bénévole ne correspond à la recherche.')
    list.view = { ...fixtureA, volunteers: [] }
    list.filters = NONE
    expect(list.textContent).toContain('Aucun bénévole pour l\'instant.')
    expect(field(list)).not.toBeNull()
  })

  it('read-only: static rows, no add zone, nothing clickable', () => {
    const { list } = mount(fixtureA, true)
    expect(list.textContent).toContain('Karim')
    expect(list.querySelectorAll('button')).toHaveLength(0)
    expect(list.querySelector('input')).toBeNull()
    expect(list.querySelectorAll('li > .ds-list__item').length).toBeGreaterThan(0)
  })

  it('keeps the focus on the same volunteer across a new view', () => {
    const { list } = mount()
    list.byKey('volunteer:tom')!.focus()
    list.view = { ...fixtureA }
    expect(document.activeElement).toBe(list.byKey('volunteer:tom'))
  })

  describe('chain add', () => {
    it('has the labelled field and the Ajouter button', () => {
      const { list } = mount()
      expect(list.querySelector(`label[for="${field(list).id}"]`)!.textContent).toBe('Nouveau bénévole')
      expect(addButton(list)).toBeTruthy()
    })

    it('limits the name to 100 characters', () => {
      const { list } = mount()
      expect(field(list).getAttribute('maxlength')).toBe('100')
    })

    it('Enter then the button send Léa then Tom, clear and keep the focus', () => {
      const { list, send } = mount()
      field(list).focus()
      typeIn(field(list), '  Léa ')
      enter(field(list))
      expect(send).toHaveBeenLastCalledWith('CreateVolunteer', { name: 'Léa' })
      expect(field(list).value).toBe('')
      expect(document.activeElement).toBe(field(list))
      typeIn(field(list), 'Tom')
      addButton(list).click()
      expect(send).toHaveBeenLastCalledWith('CreateVolunteer', { name: 'Tom' })
      expect(field(list).value).toBe('')
      expect(document.activeElement).toBe(field(list))
    })

    it('sends nothing for an empty name', () => {
      const { list, send } = mount()
      enter(field(list))
      typeIn(field(list), '   ')
      addButton(list).click()
      expect(send).not.toHaveBeenCalled()
    })

    it('puts the name back and shows the refusal in the field error', async () => {
      const { list } = mount(fixtureA, false, NONE, vi.fn().mockRejectedValue(new Error('Un bénévole avec le nom "X" existe déjà.')))
      typeIn(field(list), 'Léa')
      enter(field(list))
      await flush()
      expect(field(list).value).toBe('Léa')
      expect(list.querySelector('.ds-field__error')!.textContent).toContain('Un bénévole avec le nom "X" existe déjà.')
      expect(field(list).getAttribute('aria-invalid')).toBe('true')
    })

    it('keeps the typed text and focus when a new view arrives', () => {
      const { list } = mount()
      field(list).focus()
      typeIn(field(list), 'Zo')
      list.view = { ...fixtureA }
      expect(field(list).value).toBe('Zo')
      expect(document.activeElement).toBe(field(list))
    })
  })

  describe('Coller une liste', () => {
    const toggle = (root: ParentNode) => [...root.querySelectorAll('button')].find(b => b.textContent === 'Coller une liste')!

    it('toggles the inline panel, aria-expanded and focuses the textarea', () => {
      const { list } = mount()
      expect(toggle(list).getAttribute('aria-expanded')).toBe('false')
      expect(list.querySelector('bulk-add-volunteers')).toBeNull()
      toggle(list).click()
      expect(toggle(list).getAttribute('aria-expanded')).toBe('true')
      expect(list.querySelector('bulk-add-volunteers')).not.toBeNull()
      expect(document.activeElement).toBe(list.querySelector('textarea'))
      toggle(list).click()
      expect(toggle(list).getAttribute('aria-expanded')).toBe('false')
      expect(list.querySelector('bulk-add-volunteers')).toBeNull()
    })

    it('feeds the panel the existing names and sends through the list', async () => {
      const { list, send } = mount()
      toggle(list).click()
      const area = list.querySelector('textarea')!
      area.value = 'Léa\n\n  léa \nTom\nZoé\nAna'
      area.dispatchEvent(new Event('input', { bubbles: true }))
      expect(list.querySelector('[role="status"]')!.textContent).toBe('2 nouveaux, 3 déjà présents, 1 ligne vide')
      ;[...list.querySelectorAll('button')].find(b => b.textContent === 'Ajouter 2 bénévoles')!.click()
      await flush()
      expect(send.mock.calls.map(c => c[1])).toEqual([{ name: 'Zoé' }, { name: 'Ana' }])
    })

    it('keeps the panel and its text open across a new view', () => {
      const { list } = mount()
      toggle(list).click()
      const area = list.querySelector('textarea')!
      area.value = 'Zo'
      area.dispatchEvent(new Event('input', { bubbles: true }))
      list.view = { ...fixtureA }
      expect(list.querySelector('textarea')!.value).toBe('Zo')
    })
  })

  describe('a11y', () => {
    beforeAll(() => { axe.configure({ rules: [{ id: 'color-contrast', enabled: false }] }) })

    it('has no axe violation, no style attribute, no Bootstrap class', async () => {
      const view: CrewView = {
        ...fixtureA,
        schedule: { ...fixtureA.schedule!, assignments: [...fixtureA.schedule!.assignments, { id: 'a9', volunteerId: 'lea', slotId: 'accueil-sam' }] },
      }
      const { list } = mount(view)
      ;[...list.querySelectorAll('button')].find(b => b.textContent === 'Coller une liste')!.click()
      const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
      expect(res.violations).toEqual([])
      expect(list.querySelectorAll('[style]')).toHaveLength(0)
      for (const cls of ['btn', 'card', 'list-group', 'form-control']) expect(list.querySelector(`.${cls}`)).toBeNull()
    })
  })
})
