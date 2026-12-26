import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './VolunteersViewList'
import type { VolunteersViewList } from './VolunteersViewList'
import { fixtureA } from '../../../application/planning/fixtureA'
import type { CrewView } from '../../../application/planning/CrewView'
import type { PlanningFilters } from '../../../application/planning/filters'

const NONE: PlanningFilters = { days: new Set(), todoOnly: false, search: '' }

function mount(view: CrewView = fixtureA, readonly = false, filters: PlanningFilters = NONE) {
  const list = document.createElement('volunteers-view-list') as VolunteersViewList
  list.readonly = readonly
  list.filters = filters
  list.view = view
  const main = document.createElement('main')
  main.append(list)
  document.body.append(main)
  return { list }
}

afterEach(() => document.body.replaceChildren())

describe('VolunteersViewList', () => {
  it('stacks its content with the design-system gap', () => {
    const { list } = mount()
    expect(list.classList.contains('ds-stack')).toBe(true)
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
    expect(list.textContent).toBe('Aucun bénévole pour l\'instant.')
  })

  it('read-only: static rows, nothing clickable', () => {
    const { list } = mount(fixtureA, true)
    expect(list.textContent).toContain('Karim')
    expect(list.querySelectorAll('button')).toHaveLength(0)
    expect(list.querySelectorAll('li > .ds-list__item').length).toBeGreaterThan(0)
  })

  it('only lists: adding is in the panel opened from the section header', () => {
    const { list } = mount()
    expect(list.querySelector('input, textarea, bulk-add-volunteers')).toBeNull()
    expect([...list.querySelectorAll('button')].every(b => b.dataset.key?.startsWith('volunteer:'))).toBe(true)
  })

  it('keeps the focus on the same volunteer across a new view', () => {
    const { list } = mount()
    list.byKey('volunteer:tom')!.focus()
    list.view = { ...fixtureA }
    expect(document.activeElement).toBe(list.byKey('volunteer:tom'))
  })

  describe('a11y', () => {
    beforeAll(() => { axe.configure({ rules: [{ id: 'color-contrast', enabled: false }] }) })

    it('has no axe violation, no style attribute, no Bootstrap class', async () => {
      const view: CrewView = {
        ...fixtureA,
        schedule: { ...fixtureA.schedule!, assignments: [...fixtureA.schedule!.assignments, { id: 'a9', volunteerId: 'lea', slotId: 'accueil-sam' }] },
      }
      const { list } = mount(view)
      const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
      expect(res.violations).toEqual([])
      expect(list.querySelectorAll('[style]')).toHaveLength(0)
      for (const cls of ['btn', 'card', 'list-group', 'form-control']) expect(list.querySelector(`.${cls}`)).toBeNull()
    })
  })
})
