import { afterEach, describe, expect, it, vi } from 'vitest'
import { dayChips, searchBox } from './filters'

afterEach(() => document.body.replaceChildren())

describe('dayChips', () => {
  const make = (names = ['samedi', 'dimanche'], pressed: string[] = []) => {
    const onChange = vi.fn<(days: ReadonlySet<string>) => void>()
    const days = dayChips(onChange)
    document.body.append(days.root)
    days.sync(names, new Set(pressed))
    return { days, onChange, chips: () => [...days.root.querySelectorAll('button')] }
  }

  it('is a joined group « Jours »: short text, full name, pressed state, no icon', () => {
    const { days, chips } = make(['samedi', 'dimanche'], ['dimanche'])
    expect(days.root.className).toBe('ds-chips ds-chips--joined')
    expect(days.root.getAttribute('role')).toBe('group')
    expect(days.root.getAttribute('aria-label')).toBe('Jours')
    expect(chips().map(c => [c.type, c.className, c.textContent, c.getAttribute('aria-label'), c.getAttribute('aria-pressed')])).toEqual([
      ['button', 'ds-chip', 'Sam', 'Samedi', 'false'], ['button', 'ds-chip', 'Dim', 'Dimanche', 'true'],
    ])
    expect(days.root.querySelector('ds-icon')).toBeNull()
  })

  it('is hidden while there is no day', () => {
    const days = dayChips(vi.fn())
    expect(days.root.hidden).toBe(true)
    days.sync(['samedi'], new Set())
    expect(days.root.hidden).toBe(false)
    days.sync([], new Set())
    expect(days.root.hidden).toBe(true)
  })

  it('a click gives the days with, then without, the clicked one, and leaves the given set alone', () => {
    const { days, onChange, chips } = make(['samedi', 'dimanche'], ['samedi'])
    chips()[1].click()
    expect([...onChange.mock.calls[0][0]]).toEqual(['samedi', 'dimanche'])
    expect(chips()[1].getAttribute('aria-pressed')).toBe('false') // the owner decides
    days.sync(['samedi', 'dimanche'], onChange.mock.calls[0][0])
    chips()[0].click()
    expect([...onChange.mock.calls[1][0]]).toEqual(['dimanche'])
  })

  it('keeps the buttons and the focus while the days are the same', () => {
    const { days, chips } = make()
    const first = chips()[0]
    first.focus()
    days.sync(['samedi', 'dimanche'], new Set(['samedi']))
    expect(chips()[0]).toBe(first)
    expect(document.activeElement).toBe(first)
  })
})

describe('searchBox', () => {
  it('is a named search field with its icon and hint text, and tells what is typed', () => {
    const onInput = vi.fn()
    const box = searchBox('Rechercher un poste', 'Rechercher', onInput)
    expect(box.root.className).toBe('ds-search')
    expect(box.root.firstElementChild!.getAttribute('name')).toBe('search')
    expect(box.root.lastElementChild).toBe(box.input)
    expect(box.input.type).toBe('search')
    expect(box.input.className).toBe('ds-field__input')
    expect(box.input.getAttribute('aria-label')).toBe('Rechercher un poste')
    expect(box.input.placeholder).toBe('Rechercher')
    box.input.value = 'bar'
    box.input.dispatchEvent(new Event('input'))
    expect(onInput).toHaveBeenCalledWith('bar')
  })
})
