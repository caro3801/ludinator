import { beforeEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './DsMenu'
import './DsIcon'
import type { DsMenu } from './DsMenu'

const OPTIONS = [
  { value: 'name', label: 'Nom (A → Z)' }, { value: 'todo', label: "À compléter d'abord" }, { value: 'late', label: 'Plus tard' },
]

function make(value = 'name') {
  const menu = document.createElement('ds-menu')
  menu.setAttribute('label', 'Trier par')
  menu.setAttribute('icon', 'sort')
  menu.options = OPTIONS
  menu.value = value
  const outside = document.createElement('button')
  outside.textContent = 'Ailleurs'
  const main = document.createElement('main')
  main.append(menu, outside)
  document.body.append(main)
  const change = vi.fn()
  menu.addEventListener('change', e => change((e as CustomEvent<{ value: string }>).detail))
  return { menu, main, outside, change }
}
const trigger = (m: DsMenu) => m.querySelector<HTMLButtonElement>('.ds-menu__button')!
const items = (m: DsMenu) => [...m.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')]
const key = (k: string) => {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })
  document.activeElement!.dispatchEvent(e)
  return e
}

describe('ds-menu', () => {
  beforeEach(() => { document.body.innerHTML = '' })

  it('is an icon button named by the label and the current choice, closed', () => {
    const { menu } = make()
    const b = trigger(menu)
    expect(b.type).toBe('button')
    expect(b.querySelector('ds-icon')!.getAttribute('name')).toBe('sort')
    expect(b.getAttribute('aria-label')).toBe('Trier par : Nom (A → Z)')
    expect(b.title).toBe('Trier par : Nom (A → Z)')
    expect(b.getAttribute('aria-haspopup')).toBe('menu')
    expect(b.getAttribute('aria-expanded')).toBe('false')
    expect(menu.open).toBe(false)
    expect(menu.querySelector<HTMLElement>('.ds-menu__panel')!.hidden).toBe(true)
  })

  it.each(['click', 'ArrowDown'])('opens on %s, with the focus on the current choice', how => {
    const { menu } = make('todo')
    trigger(menu).focus()
    if (how === 'click') trigger(menu).click() // Enter and Space are clicks for a button
    else expect(key(how).defaultPrevented).toBe(true)
    expect(menu.open).toBe(true)
    expect(trigger(menu).getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(items(menu)[1])
  })

  it('a second click on the button closes', () => {
    const { menu } = make()
    trigger(menu).click()
    trigger(menu).click()
    expect(menu.open).toBe(false)
    expect(document.activeElement).toBe(trigger(menu))
  })

  it('is a named menu of choices, the current one checked with the check icon', () => {
    const { menu } = make('todo')
    trigger(menu).click()
    const list = menu.querySelector('[role="menu"]')!
    expect(document.getElementById(list.getAttribute('aria-labelledby')!)!.textContent).toBe('Trier par')
    expect(items(menu).map(i => [i.value, i.textContent, i.getAttribute('aria-checked'), i.querySelector('ds-icon[name="check"]') !== null])).toEqual([
      ['name', 'Nom (A → Z)', 'false', false], ['todo', "À compléter d'abord", 'true', true], ['late', 'Plus tard', 'false', false],
    ])
  })

  it('the arrows go round, Home and End reach the ends', () => {
    const { menu } = make()
    trigger(menu).click()
    const at = () => items(menu).indexOf(document.activeElement as HTMLButtonElement)
    const path = ['ArrowUp', 'ArrowDown', 'ArrowDown', 'End', 'Home'].map(k => { key(k); return at() })
    expect(path).toEqual([2, 0, 1, 2, 0])
  })

  it('choosing closes, gives the focus back and emits change once', () => {
    const { menu, change } = make()
    trigger(menu).click()
    items(menu)[1].click()
    expect(menu.open).toBe(false)
    expect(menu.value).toBe('todo')
    expect(trigger(menu).getAttribute('aria-label')).toBe("Trier par : À compléter d'abord")
    expect(document.activeElement).toBe(trigger(menu))
    expect(change.mock.calls).toEqual([[{ value: 'todo' }]])
  })

  it('choosing the current choice closes without change', () => {
    const { menu, change } = make()
    trigger(menu).click()
    items(menu)[0].click()
    expect(menu.open).toBe(false)
    expect(change).not.toHaveBeenCalled()
  })

  it('Escape closes the menu only: no change, focus back, a drawer around it stays open', () => {
    const { menu, main, change } = make()
    const parent = vi.fn()
    main.addEventListener('keydown', parent)
    trigger(menu).click()
    expect(key('Escape').defaultPrevented).toBe(true) // a modal dialog would close otherwise
    expect(menu.open).toBe(false)
    expect(document.activeElement).toBe(trigger(menu))
    expect(change).not.toHaveBeenCalled()
    expect(parent).not.toHaveBeenCalled()
    key('Escape') // closed: not ours
    expect(parent).toHaveBeenCalledTimes(1)
  })

  it('Tab closes and lets the focus go on from the button', () => {
    const { menu } = make()
    trigger(menu).click()
    expect(key('Tab').defaultPrevented).toBe(false)
    expect(menu.open).toBe(false)
    expect(document.activeElement).toBe(trigger(menu))
  })

  it('a press on its title keeps the focus on the choice: the keys still work', () => {
    const { menu } = make()
    trigger(menu).click()
    const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    menu.querySelector('.ds-menu__title')!.dispatchEvent(press)
    expect(press.defaultPrevented).toBe(true)
  })

  it('opens from the start edge of the button when the other side would leave the screen', () => {
    const { menu } = make()
    const panel = menu.querySelector<HTMLElement>('.ds-menu__panel')!
    const left = vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue({ left: -40 } as DOMRect)
    trigger(menu).click()
    expect(menu.getAttribute('data-align')).toBe('start')
    trigger(menu).click()
    left.mockReturnValue({ left: 16 } as DOMRect)
    trigger(menu).click()
    expect(menu.hasAttribute('data-align')).toBe(false)
  })

  it('a press or a focus elsewhere closes, without taking the focus back', () => {
    const { menu, outside } = make()
    trigger(menu).click()
    outside.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(menu.open).toBe(false)
    trigger(menu).click()
    outside.focus()
    expect(menu.open).toBe(false)
    expect(document.activeElement).toBe(outside)
  })

  it('stays open with its items and the focus when given the same options or a new value', () => {
    const { menu } = make()
    trigger(menu).click()
    const before = items(menu)
    before[2].focus()
    menu.options = OPTIONS.map(o => ({ ...o }))
    menu.value = 'todo'
    expect(menu.open).toBe(true)
    expect(items(menu)).toEqual(before)
    expect(items(menu).map(i => i.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false'])
    expect(document.activeElement).toBe(before[2])
  })

  it('closes when its options change, when it is hidden and when it leaves the page', () => {
    const { menu, main } = make()
    trigger(menu).click()
    menu.options = OPTIONS.slice(0, 2)
    expect(menu.open).toBe(false)
    expect(items(menu)).toHaveLength(2)
    trigger(menu).click()
    menu.hidden = true
    expect(menu.open).toBe(false)
    menu.hidden = false
    trigger(menu).click()
    menu.remove()
    expect(menu.open).toBe(false)
    main.append(menu)
    expect(menu.querySelectorAll('.ds-menu__button')).toHaveLength(1)
  })

  it('is marked active only when the choice is not the first option; an unknown value is the first one', () => {
    const { menu } = make()
    expect(menu.hasAttribute('data-active')).toBe(false)
    menu.value = 'todo'
    expect(menu.hasAttribute('data-active')).toBe(true)
    menu.value = 'nope'
    expect(menu.value).toBe('name')
    expect(menu.hasAttribute('data-active')).toBe(false)
  })

  it('has no style attribute and no axe violation, closed and open', async () => {
    const { menu } = make('todo')
    const violations = async () => (await axe.run(document.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })).violations.map(v => v.id)
    expect(await violations()).toEqual([])
    trigger(menu).click()
    expect(await violations()).toEqual([])
    expect(document.querySelectorAll('[style]')).toHaveLength(0)
  }, 20_000)
})
