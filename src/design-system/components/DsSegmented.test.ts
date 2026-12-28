import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import './DsSegmented'

function make(value?: string): HTMLElement {
  const s = document.createElement('ds-segmented')
  s.setAttribute('label', 'Vue')
  if (value !== undefined) s.setAttribute('value', value)
  for (const [v, t] of [['todo', 'À compléter'], ['volunteer', 'Par bénévole'], ['grid', 'Grille']]) {
    const b = document.createElement('button')
    b.value = v
    b.textContent = t
    s.append(b)
  }
  document.body.append(s)
  return s
}
const opts = (s: HTMLElement) => [...s.querySelectorAll<HTMLButtonElement>('button')]
const checked = (s: HTMLElement) => opts(s).filter(b => b.getAttribute('aria-checked') === 'true').map(b => b.value)
const val = (s: HTMLElement) => (s as HTMLElement & { value: string }).value
const key = (el: HTMLElement, k: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))

describe('ds-segmented', () => {
  beforeEach(() => { document.body.innerHTML = '' })

  it('enhances author buttons in place as a labelled radiogroup', () => {
    const s = make('volunteer')
    const before = opts(s)
    expect(s.getAttribute('role')).toBe('radiogroup')
    expect(s.getAttribute('aria-label')).toBe('Vue')
    expect(before).toHaveLength(3)
    for (const b of before) {
      expect(b.type).toBe('button')
      expect(b.getAttribute('role')).toBe('radio')
    }
    expect(checked(s)).toEqual(['volunteer'])
    expect(before.map(b => b.tabIndex)).toEqual([-1, 0, -1])
    expect(before[0]!.textContent).toBe('À compléter')
  })

  it('selects the first option for unknown or missing value and reflects it', () => {
    const a = make('nope')
    expect(checked(a)).toEqual(['todo'])
    expect(a.getAttribute('value')).toBe('todo')
    expect(val(a)).toBe('todo')
    document.body.innerHTML = ''
    const b = make()
    expect(checked(b)).toEqual(['todo'])
    expect(b.getAttribute('value')).toBe('todo')
  })

  it('click selects and emits change once; clicking selected emits nothing', () => {
    const s = make('todo')
    const spy = vi.fn()
    s.addEventListener('change', e => spy((e as CustomEvent<{ value: string }>).detail))
    opts(s)[2]!.click()
    expect(checked(s)).toEqual(['grid'])
    expect(val(s)).toBe('grid')
    expect(s.getAttribute('value')).toBe('grid')
    expect(opts(s).map(b => b.tabIndex)).toEqual([-1, -1, 0])
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledWith({ value: 'grid' })
    opts(s)[2]!.click()
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('an unavailable option (aria-disabled) is never chosen: a click or Enter says so', () => {
    const s = make('volunteer')
    opts(s)[0]!.setAttribute('aria-disabled', 'true')
    const change = vi.fn()
    const unavailable = vi.fn()
    s.addEventListener('change', change)
    s.addEventListener('unavailable', e => unavailable((e as CustomEvent<{ value: string }>).detail))
    opts(s)[0]!.click()
    expect(val(s)).toBe('volunteer')
    expect(change).not.toHaveBeenCalled()
    expect(unavailable).toHaveBeenCalledWith({ value: 'todo' })
  })

  it('the arrows reach an unavailable option without choosing it, and go on from there', () => {
    const s = make('volunteer')
    opts(s)[0]!.setAttribute('aria-disabled', 'true')
    const unavailable = vi.fn()
    s.addEventListener('unavailable', unavailable)
    opts(s)[1]!.focus()
    key(opts(s)[1]!, 'ArrowLeft')
    expect(document.activeElement).toBe(opts(s)[0])
    expect(val(s)).toBe('volunteer')
    expect(unavailable).not.toHaveBeenCalled()
    key(opts(s)[0]!, 'ArrowLeft')
    expect(document.activeElement).toBe(opts(s)[2])
    expect(val(s)).toBe('grid')
  })

  it('falls back to the first available option', () => {
    const s = document.createElement('ds-segmented')
    s.innerHTML = '<button value="a" aria-disabled="true">A</button><button value="b">B</button>'
    document.body.append(s)
    expect(val(s)).toBe('b')
  })

  it('an unavailable option looks it, in high contrast too', () => {
    const css = readFileSync('src/design-system/components/segmented.css', 'utf8')
    expect(css).toMatch(/ds-segmented > button\[aria-disabled="true"\] \{[^}]*color: var\(--color-text-muted\);[^}]*cursor: not-allowed;/)
    expect(css).toMatch(/:root\[data-theme="contrast"\] ds-segmented > button\[aria-disabled="true"\] \{ text-decoration: line-through; \}/)
  })

  it('change bubbles', () => {
    const s = make('todo')
    const spy = vi.fn()
    document.body.addEventListener('change', spy)
    opts(s)[1]!.click()
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('programmatic value updates selection without change', () => {
    const s = make('todo')
    const spy = vi.fn()
    s.addEventListener('change', spy)
    ;(s as HTMLElement & { value: string }).value = 'volunteer'
    expect(checked(s)).toEqual(['volunteer'])
    s.setAttribute('value', 'grid')
    expect(checked(s)).toEqual(['grid'])
    expect(opts(s).map(b => b.tabIndex)).toEqual([-1, -1, 0])
    expect(spy).not.toHaveBeenCalled()
  })

  it('arrow keys move selection and focus with wrap', () => {
    const s = make('grid')
    const spy = vi.fn()
    s.addEventListener('change', e => spy((e as CustomEvent<{ value: string }>).detail.value))
    opts(s)[2]!.focus()
    key(opts(s)[2]!, 'ArrowRight')
    expect(checked(s)).toEqual(['todo'])
    expect(document.activeElement).toBe(opts(s)[0])
    key(opts(s)[0]!, 'ArrowLeft')
    expect(checked(s)).toEqual(['grid'])
    expect(document.activeElement).toBe(opts(s)[2])
    key(opts(s)[2]!, 'ArrowDown')
    expect(checked(s)).toEqual(['todo'])
    key(opts(s)[0]!, 'ArrowUp')
    expect(checked(s)).toEqual(['grid'])
    expect(spy.mock.calls.map(c => c[0])).toEqual(['todo', 'grid', 'todo', 'grid'])
  })

  it('Home and End select first and last', () => {
    const s = make('volunteer')
    opts(s)[1]!.focus()
    key(opts(s)[1]!, 'End')
    expect(checked(s)).toEqual(['grid'])
    expect(document.activeElement).toBe(opts(s)[2])
    key(opts(s)[2]!, 'Home')
    expect(checked(s)).toEqual(['todo'])
    expect(document.activeElement).toBe(opts(s)[0])
  })

  it('ignores other keys', () => {
    const s = make('todo')
    const spy = vi.fn()
    s.addEventListener('change', spy)
    key(opts(s)[0]!, 'a')
    expect(spy).not.toHaveBeenCalled()
  })

  it('does not rebuild on reconnect', () => {
    const s = make('volunteer')
    const first = opts(s)
    s.remove()
    document.body.append(s)
    expect(opts(s)).toEqual(first)
    expect(checked(s)).toEqual(['volunteer'])
    first[2]!.click()
    expect(checked(s)).toEqual(['grid'])
  })

  it('updates aria-label when label changes', () => {
    const s = make('todo')
    s.setAttribute('label', 'Affichage')
    expect(s.getAttribute('aria-label')).toBe('Affichage')
  })

  it('enhances options added after connect', async () => {
    const s = make('todo')
    const b = document.createElement('button')
    b.value = 'extra'
    b.textContent = 'Extra'
    s.append(b)
    await Promise.resolve()
    expect(b.getAttribute('role')).toBe('radio')
    expect(b.type).toBe('button')
    expect(b.getAttribute('aria-checked')).toBe('false')
    expect(b.tabIndex).toBe(-1)
    const spy = vi.fn()
    s.addEventListener('change', e => spy((e as CustomEvent<{ value: string }>).detail.value))
    b.click()
    expect(checked(s)).toEqual(['extra'])
    key(b, 'ArrowRight')
    expect(checked(s)).toEqual(['todo'])
    expect(spy.mock.calls.map(c => c[0])).toEqual(['extra', 'todo'])
  })

  it('does not duplicate listeners when options are re-observed', async () => {
    const s = make('todo')
    s.append(document.createElement('button'))
    await Promise.resolve()
    const spy = vi.fn()
    s.addEventListener('change', spy)
    opts(s)[1]!.click()
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('css keeps focus rings visible and tokens-only', () => {
    const css = readFileSync('src/design-system/components/segmented.css', 'utf8')
    expect(css).not.toMatch(/overflow\s*:\s*hidden/)
    expect(css).not.toMatch(/\d+px/)
    expect(css).toMatch(/:focus-visible[^}]*z-index/)
  })

  it('css rounds the end options to the frame inner curve, with no bottom border to bend or miter', () => {
    const css = readFileSync('src/design-system/components/segmented.css', 'utf8')
    const inner = 'calc(var(--radius-md) - var(--border-width))'
    const rule = (selector: string): string => {
      const start = css.indexOf(`${selector} {`)
      return start < 0 ? '' : css.slice(start, css.indexOf('}', start))
    }
    // The frame clips the options to its inner curve; when the focus lifts the clip, the end options take that curve.
    expect(rule('ds-segmented')).toMatch(/overflow:\s*clip/)
    expect(rule('ds-segmented:has(> button:focus-visible) > button:first-child')).toContain(inner)
    expect(rule('ds-segmented:has(> button:focus-visible) > button:last-child')).toContain(inner)
    expect(css).not.toMatch(/button:(first|last)-child\s*\{[^}]*var\(--radius-md\);/)
    // The selection bar is a flat background layer inset from the edges: it neither bends with the
    // rounded corners nor mitres with the separators, and accent surrounds it…
    expect(rule('ds-segmented > button')).not.toMatch(/border-block-end/)
    const selected = rule('ds-segmented > button[aria-checked="true"]')
    expect(selected).not.toMatch(/box-shadow/)
    expect(selected).toMatch(/linear-gradient\(var\(--color-on-accent\), var\(--color-on-accent\)\)/)
    expect(selected).toMatch(/center bottom var\(--space-1\) \/ calc\(100% - 2 \* var\(--space-3\)\) var\(--space-1\) no-repeat/)
    expect(selected).toMatch(/var\(--color-accent\);/)
    // …and forced-colours mode, which replaces backgrounds, gets a real bottom border instead.
    expect(css).toMatch(/@media \(forced-colors: active\)\s*\{[^}]*button\[aria-checked="true"\][^}]*border-block-end:\s*var\(--space-1\) solid CanvasText/)
  })
})
