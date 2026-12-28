import { afterEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './ProgrammeFiltersBar'
import { FILTERS_CHANGE, type ProgrammeFiltersBar } from './ProgrammeFiltersBar'
import type { ProgrammeFilters } from '../../../application/programme/programmeView'

const none: ProgrammeFilters = { days: new Set(), search: '' }

function mount(days = ['samedi', 'dimanche'], filters = none) {
  const bar = document.createElement('programme-filters-bar') as ProgrammeFiltersBar
  const main = document.createElement('main')
  main.append(bar)
  document.body.append(main)
  bar.setState({ days, filters })
  const changes: ProgrammeFilters[] = []
  bar.addEventListener(FILTERS_CHANGE, e => changes.push((e as CustomEvent<ProgrammeFilters>).detail))
  return { bar, changes }
}

const chips = (bar: HTMLElement) => [...bar.querySelectorAll<HTMLButtonElement>('.ds-chips button')]

afterEach(() => document.body.replaceChildren())

describe('ProgrammeFiltersBar', () => {
  it('is a design-system toolbar', () => {
    const { bar } = mount()
    expect(bar.className).toBe('ds-toolbar')
  })

  it('without any day, the empty group takes no row of the toolbar', () => {
    const { bar } = mount([])
    const group = bar.querySelector<HTMLElement>('.ds-chips')!
    expect(group.hidden).toBe(true)
    bar.setState({ days: ['samedi'], filters: none })
    expect(group.hidden).toBe(false)
  })

  it('shows one chip per day in a group « Jours », no « À compléter » chip and no sort', () => {
    const { bar } = mount()
    expect(bar.querySelector('.ds-chips')!.classList.contains('ds-chips--joined')).toBe(true)
    expect(bar.querySelector('ds-menu')).toBeNull()
    expect(bar.querySelector('.ds-chips')!.getAttribute('aria-label')).toBe('Jours')
    expect(chips(bar).map(c => [c.textContent, c.getAttribute('aria-label'), c.getAttribute('aria-pressed')])).toEqual([
      ['Sam', 'Samedi', 'false'], ['Dim', 'Dimanche', 'false'],
    ])
    expect(bar.textContent).not.toContain('À compléter')
  })

  it('toggles a day', () => {
    const { bar, changes } = mount()
    chips(bar)[1].click()
    expect([...changes[0].days]).toEqual(['dimanche'])
    bar.setState({ days: ['samedi', 'dimanche'], filters: changes[0] })
    expect(chips(bar)[1].getAttribute('aria-pressed')).toBe('true')
    chips(bar)[1].click()
    expect([...changes[1].days]).toEqual([])
  })

  it('keeps the chips (and the focus) while the days are the same', () => {
    const { bar } = mount()
    const first = chips(bar)[0]
    first.focus()
    bar.setState({ days: ['samedi', 'dimanche'], filters: none })
    expect(chips(bar)[0]).toBe(first)
    expect(document.activeElement).toBe(first)
  })

  it('has a search field « Rechercher une personne ou une activité »', () => {
    const { bar, changes } = mount()
    const input = bar.querySelector('input')!
    expect(input.type).toBe('search')
    expect(input.getAttribute('aria-label')).toBe('Rechercher une personne ou une activité')
    expect(input.placeholder).toBe('Personne ou activité')
    input.value = 'ines'
    input.dispatchEvent(new Event('input'))
    expect(changes[0].search).toBe('ines')
  })

  it('focusSearch puts the focus in the search field', () => {
    const { bar } = mount()
    bar.focusSearch()
    expect(document.activeElement).toBe(bar.querySelector('input'))
  })

  it('has no style attribute and no axe violation', async () => {
    mount()
    expect(document.querySelectorAll('[style]')).toHaveLength(0)
    const results = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(results.violations).toEqual([])
  }, 20_000) // axe over a whole screen can exceed the 5 s default under load
})
