import { afterEach, describe, expect, it } from 'vitest'
import axe from 'axe-core'
import './CrewStatsView'
import type { CrewStatsView } from './CrewStatsView'
import { fixtureA } from '../../application/planning/fixtureA'
import type { CrewView } from '../../application/planning/CrewView'

function mount(view: CrewView = fixtureA) {
  const el = document.createElement('crew-stats-view') as CrewStatsView
  el.view = view
  const main = document.createElement('main')
  main.append(el)
  document.body.append(main)
  return el
}

const text = (n: Element) => [...n.querySelectorAll('.ds-list__title, .ds-list__meta, ds-status')].map(p => p.textContent).join(' ')

afterEach(() => document.body.replaceChildren())

describe('CrewStatsView', () => {
  it('stacks its content with the design-system gap', () => {
    expect(mount().classList.contains('ds-stack')).toBe(true)
  })

  it('has the two sections', () => {
    const el = mount()
    expect([...el.querySelectorAll('h2')].map(h => h.textContent)).toEqual(['Heures par bénévole', 'Remplissage des postes'])
  })

  it('lists volunteers by hours descending: Karim first with « 6 h 30 »', () => {
    const rows = [...mount().querySelectorAll('.ds-list')[0].querySelectorAll('li')]
    expect(text(rows[0])).toBe('Karim 6 h 30')
    expect(rows.map(text)).toEqual(['Karim 6 h 30', 'Inès 4 h', 'Max 4 h', 'Léa 2 h', 'Tom 2 h', 'Paul 0 h'])
  })

  it('lists each post with « n / m créneaux complets », success only when all complete', () => {
    const rows = [...mount().querySelectorAll('.ds-list')[1].querySelectorAll('li')]
    expect(rows.map(text)).toEqual([
      'Bar 0 / 3 créneaux complets', 'Montage 0 / 2 créneaux complets', 'Accueil 1 / 1 créneaux complets',
      'Cuisine 2 / 2 créneaux complets', 'Parking 0 / 0 créneaux complets',
    ])
    const tones = rows.map(r => r.querySelector('ds-status')!.getAttribute('tone'))
    expect(tones).toEqual(['warning', 'warning', 'success', 'success', 'warning'])
  })

  it('has no style attribute and no Bootstrap class', () => {
    const el = mount()
    expect(el.querySelector('[style]')).toBeNull()
    expect(el.innerHTML).not.toMatch(/class="[^"]*\b(table|text-end|text-muted|mt-3)\b/)
  })

  it('has no axe violation', async () => {
    const el = mount()
    expect((await axe.run(el.parentElement!)).violations).toEqual([])
  })
})
