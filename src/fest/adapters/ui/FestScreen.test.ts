import { afterEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './FestScreen'
import type { FestScreen } from './FestScreen'
import type { FestViewStore } from '../../ports/FestViewStore'
import type { FestSection } from '../../domain/festSection'
import { fixtureFest, fixtureEditionDays } from '../../application/programme/fixtureFest'

class MemoryStore implements FestViewStore {
  constructor(public section: FestSection = 'programme') {}
  load(): FestSection { return this.section }
  save = vi.fn((section: FestSection) => { this.section = section })
}

function mount(store: FestViewStore = new MemoryStore()): FestScreen {
  const screen = document.createElement('fest-screen') as FestScreen
  screen.viewStore = store
  screen.toast = vi.fn()
  screen.send = vi.fn().mockResolvedValue({})
  screen.user = { id: 'u-lea', name: 'Léa Martin', role: 'staff' }
  screen.editionDays = fixtureEditionDays
  screen.view = fixtureFest
  const main = document.createElement('main')
  main.className = 'ds-page'
  main.append(screen)
  document.body.append(main)
  return screen
}

const choose = (screen: FestScreen, label: string) =>
  [...screen.querySelectorAll('ds-segmented button')].find(b => b.textContent?.trim() === label)!.dispatchEvent(new MouseEvent('click', { bubbles: true }))

afterEach(() => document.body.replaceChildren())

describe('FestScreen', () => {
  it('has a visually hidden h1 « Fest » and a « Fest » segmented control with the three sections', () => {
    const screen = mount()
    const h1 = screen.querySelector('h1')!
    expect(h1.textContent).toBe('Fest')
    expect(h1.classList.contains('ds-visually-hidden')).toBe(true)
    const seg = screen.querySelector('ds-segmented')!
    expect(seg.getAttribute('label')).toBe('Fest')
    expect([...seg.querySelectorAll('button')].map(b => [b.value, b.textContent?.trim()])).toEqual([
      ['programme', 'Programme'], ['entries', 'Entrées'], ['attendance', 'Fréquentation'],
    ])
  })

  it('opens on « Programme » and shows only the chosen pane', () => {
    const screen = mount()
    expect(screen.programmePane.hidden).toBe(false)
    expect(screen.entriesPane.hidden).toBe(true)
    expect(screen.attendancePane.hidden).toBe(true)
    choose(screen, 'Entrées')
    expect(screen.programmePane.hidden).toBe(true)
    expect(screen.entriesPane.hidden).toBe(false)
    expect(screen.attendancePane.hidden).toBe(true)
  })

  it('saves the chosen section and a new screen opens on it', () => {
    const store = new MemoryStore()
    choose(mount(store), 'Entrées')
    expect(store.save).toHaveBeenCalledWith('entries')
    document.body.replaceChildren()
    const again = mount(store)
    expect(again.querySelector('ds-segmented')!.getAttribute('value')).toBe('entries')
    expect(again.entriesPane.hidden).toBe(false)
    expect(again.programmePane.hidden).toBe(true)
  })

  it('emits section-change with the section', () => {
    const screen = mount()
    const handler = vi.fn()
    screen.addEventListener('section-change', e => handler((e as CustomEvent).detail))
    choose(screen, 'Fréquentation')
    expect(handler).toHaveBeenCalledWith({ section: 'attendance' })
  })

  it('renders no style attribute and has no axe violation', async () => {
    const screen = mount()
    expect(screen.querySelectorAll('[style]')).toHaveLength(0)
    const results = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(results.violations).toEqual([])
  })
})
