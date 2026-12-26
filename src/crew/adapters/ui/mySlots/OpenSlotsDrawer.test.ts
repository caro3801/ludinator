import { afterEach, describe, expect, it } from 'vitest'
import { OpenSlotsDrawer } from './OpenSlotsDrawer'
import './OpenSlotsDrawer'

const slot = (slotId: string, day: string) => ({ slotId, postName: 'Accueil', location: 'Hall', day, startTime: '19:00', endTime: '21:00', missing: 1 })

function mount(): OpenSlotsDrawer {
  const drawer = document.createElement('open-slots-drawer') as OpenSlotsDrawer
  document.body.append(drawer)
  return drawer
}

const names = (root: ParentNode, sections: Element[]) =>
  sections.map(s => { const t = root.querySelector(`#${s.getAttribute('aria-labelledby')}`)!; return [t.tagName, t.textContent] })

afterEach(() => document.body.replaceChildren())

describe('OpenSlotsDrawer', () => {
  it('is a column of named sections', () => {
    const d = mount()
    d.slots = [slot('a', 'samedi'), slot('b', 'dimanche'), slot('c', 'samedi')]
    expect(d.className).toBe('ds-sections ds-sections--nested')
    const sections = [...d.children]
    expect(sections.every(s => s.matches('section.ds-section'))).toBe(true)
    expect(names(d, sections)).toEqual([['H3', 'Samedi'], ['H3', 'Dimanche']])
    expect(sections.map(s => s.querySelectorAll(':scope > ul.ds-list > li').length)).toEqual([2, 1])
  })

  it('says when everything is full', () => {
    const d = mount()
    d.slots = []
    expect(d.textContent).toBe('Tous les créneaux sont complets.')
  })

  it('groups by day and takes a slot', () => {
    const d = mount()
    const taken: string[] = []
    d.onTake = id => { taken.push(id) }
    d.slots = [slot('a', 'samedi'), slot('b', 'dimanche')]
    expect([...d.querySelectorAll('h3')].map(h => h.textContent)).toEqual(['Samedi', 'Dimanche'])
    d.querySelector<HTMLButtonElement>('button[aria-label="Je prends Accueil dimanche 19:00–21:00"]')!.click()
    expect(taken).toEqual(['b'])
  })

  it('marks the buttons unavailable while taking and offline, keeping them focusable', () => {
    const d = mount()
    const taken: string[] = []
    d.onTake = id => { taken.push(id); return new Promise<void>(() => {}) }
    d.slots = [slot('a', 'samedi')]
    const button = () => d.querySelector<HTMLButtonElement>('button[data-key="take:a"]')!
    button().focus()
    button().click()
    button().click()
    expect(taken).toEqual(['a'])
    expect(button().getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(button())
    d.online = false
    expect(button().disabled).toBe(false)
    expect(document.activeElement).toBe(button())
  })

  it('ignores clicks offline', () => {
    const d = mount()
    const taken: string[] = []
    d.onTake = id => { taken.push(id) }
    d.slots = [slot('a', 'samedi')]
    d.online = false
    d.querySelector<HTMLButtonElement>('button')!.click()
    expect(taken).toEqual([])
  })

  it('keeps focus across a new list, then falls back to the first button and the empty message', () => {
    const d = mount()
    d.slots = [slot('a', 'samedi'), slot('b', 'dimanche')]
    d.querySelector<HTMLButtonElement>('button[data-key="take:b"]')!.focus()
    d.slots = [slot('a', 'samedi'), slot('b', 'dimanche')]
    expect(document.activeElement).toBe(d.querySelector('button[data-key="take:b"]'))
    d.slots = [slot('a', 'samedi')]
    expect(document.activeElement).toBe(d.querySelector('button[data-key="take:a"]'))
    d.slots = []
    expect(document.activeElement).toBe(d.querySelector('p'))
  })
})
