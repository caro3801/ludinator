import { afterEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './DerouleView'
import type { DerouleView } from './DerouleView'
import { fixtureA } from '../../../application/planning/fixtureA'
import type { CrewView } from '../../../application/planning/CrewView'
import type { PlanningFilters } from '../../../application/planning/filters'

const NONE: PlanningFilters = { days: new Set(), todoOnly: false, search: '' }

function mount(view: CrewView = fixtureA, readonly = false, filters: PlanningFilters = NONE) {
  const list = document.createElement('deroule-view') as DerouleView
  list.readonly = readonly
  list.filters = filters
  list.view = view
  const main = document.createElement('main')
  main.append(list)
  document.body.append(main)
  return list
}

const names = (root: ParentNode, sections: Element[]) =>
  sections.map(s => { const t = root.querySelector(`#${s.getAttribute('aria-labelledby')}`)!; return [t.tagName, t.textContent] })

afterEach(() => document.body.replaceChildren())

describe('DerouleView', () => {
  it('is a column of named sections', () => {
    const list = mount()
    expect(list.className).toBe('ds-sections ds-sections--nested')
    const sections = [...list.children]
    expect(sections.every(s => s.matches('section.ds-section'))).toBe(true)
    // Under the « Déroulé » h2 of the screen.
    expect(names(list, sections)).toEqual([
      ['H3', 'Vendredi 3 juillet'], ['H3', 'Samedi 4 juillet'], ['H3', 'Dimanche 5 juillet'],
    ])
    expect(sections.map(s => [...s.children].map(c => c.localName))).toEqual([['h3', 'ul'], ['h3', 'ul'], ['h3', 'ul']])
    expect(list.byKey('deroule:first-day')).toBe(sections[0]!.querySelector('h3'))
    expect(list.querySelectorAll('[data-key="deroule:first-day"]')).toHaveLength(1)
  })

  it('has one h3 per day, in order, with the date when the edition has dates', () => {
    const list = mount()
    expect([...list.querySelectorAll('h3')].map(h => h.textContent)).toEqual([
      'Vendredi 3 juillet', 'Samedi 4 juillet', 'Dimanche 5 juillet',
    ])
  })

  it('has just the capitalised day name when no date is configured', () => {
    const list = mount({ ...fixtureA, editionDays: [] })
    expect([...list.querySelectorAll('h3')].map(h => h.textContent)).toEqual(['Vendredi', 'Samedi', 'Dimanche'])
  })

  it('writes rows as « start–end · post · location · names », by start time', () => {
    const list = mount()
    const rows = [...list.querySelectorAll('.ds-list')[1].querySelectorAll('li')].map(li => li.textContent?.replace(/\s+/g, ' ').trim())
    expect(rows).toEqual([
      '09:30–14:00 · Cuisine · Karim',
      '16:00–18:00 · Bar · Grande salle',
      '18:00–20:00 · Bar · Grande salle · Léa',
      '18:00–22:00 · Accueil · Entrée · Max',
    ])
  })

  it('omits the location part when the post has none', () => {
    const list = mount()
    expect(list.byKey('deroule:cuisine-ven')!.textContent?.replace(/\s+/g, ' ').trim()).toBe('08:00–10:00 · Cuisine · Karim')
  })

  it('admin: rows are buttons emitting assign with the slot id', () => {
    const list = mount()
    const heard = vi.fn()
    list.addEventListener('assign', e => heard((e as CustomEvent).detail))
    const row = list.byKey('deroule:bar-sam-18')!
    expect(row.tagName).toBe('BUTTON')
    expect(row.classList.contains('ds-list__item')).toBe(true)
    row.click()
    expect(heard).toHaveBeenCalledWith({ slotId: 'bar-sam-18' })
  })

  it('read-only: static rows, nothing interactive', () => {
    const list = mount(fixtureA, true)
    const row = list.byKey('deroule:bar-sam-18')!
    expect(row.tagName).toBe('DIV')
    expect(row.classList.contains('ds-list__item')).toBe(true)
    expect(list.querySelectorAll('button')).toHaveLength(0)
  })

  it('marks the rows that open something', () => {
    expect(mount().byKey('deroule:bar-sam-18')!.classList.contains('ds-list__item--open')).toBe(true)
    document.body.replaceChildren()
    expect(mount(fixtureA, true).querySelector('.ds-list__item--open')).toBeNull()
  })

  it('applies the shared filters', () => {
    const list = mount(fixtureA, false, { ...NONE, days: new Set(['dimanche']) })
    expect([...list.querySelectorAll('h3')].map(h => h.textContent)).toEqual(['Dimanche 5 juillet'])
    expect(list.querySelectorAll('li')).toHaveLength(1)
  })

  it('says so when there is no slot at all, or none matches the filters', () => {
    expect(mount({ ...fixtureA, posts: [] }).textContent).toContain('Aucun créneau pour l\'instant.')
    document.body.replaceChildren()
    expect(mount(fixtureA, false, { ...NONE, search: 'zzz' }).textContent).toContain('Aucun créneau ne correspond aux filtres.')
  })

  it('keeps the focus on the same row when rebuilt', () => {
    const list = mount()
    list.byKey('deroule:bar-sam-18')!.focus()
    list.view = { ...fixtureA }
    expect(document.activeElement).toBe(list.byKey('deroule:bar-sam-18'))
  })

  it('has no style attribute and no Bootstrap class', () => {
    const list = mount()
    expect(list.querySelector('[style]')).toBeNull()
    expect(list.innerHTML).not.toMatch(/class="[^"]*\b(btn|list-group|row|col|card|text-muted)\b/)
  })

  it('has no axe violation, admin or read-only', async () => {
    for (const readonly of [false, true]) {
      document.body.replaceChildren()
      const list = mount(fixtureA, readonly)
      const results = await axe.run(list.parentElement!)
      expect(results.violations).toEqual([])
    }
  })
})
