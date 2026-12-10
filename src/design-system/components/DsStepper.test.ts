import { beforeEach, describe, expect, it, vi } from 'vitest'
import './DsStepper'

function make(attrs: Record<string, string> = {}): HTMLElement {
  const s = document.createElement('ds-stepper')
  const all = { label: 'Adultes', value: '1', min: '0', max: '99', ...attrs }
  for (const [k, v] of Object.entries(all)) s.setAttribute(k, v)
  document.body.append(s)
  return s
}
const dec = (s: HTMLElement) => s.querySelector<HTMLButtonElement>('button[aria-label^="Diminuer"]')!
const inc = (s: HTMLElement) => s.querySelector<HTMLButtonElement>('button[aria-label^="Augmenter"]')!
const out = (s: HTMLElement) => s.querySelector('output')!
const value = (s: HTMLElement) => (s as HTMLElement & { value: number }).value

describe('ds-stepper', () => {
  beforeEach(() => { document.body.innerHTML = '' })

  it('renders a labelled group with buttons and output', () => {
    const s = make()
    const group = s.querySelector('[role="group"]')!
    const label = document.getElementById(group.getAttribute('aria-labelledby')!)
    expect(label?.textContent).toBe('Adultes')
    expect(dec(s).getAttribute('aria-label')).toBe('Diminuer Adultes')
    expect(inc(s).getAttribute('aria-label')).toBe('Augmenter Adultes')
    expect(dec(s).type).toBe('button')
    expect(dec(s).querySelector('ds-icon')?.getAttribute('name')).toBe('minus')
    expect(inc(s).querySelector('ds-icon')?.getAttribute('name')).toBe('plus')
    expect(out(s).getAttribute('aria-live')).toBe('polite')
    expect(out(s).textContent).toBe('1')
  })

  it('increments on + and emits change', () => {
    const s = make()
    const handler = vi.fn()
    document.body.addEventListener('change', e => handler((e as CustomEvent).detail))
    inc(s).click()
    expect(value(s)).toBe(2)
    expect(s.getAttribute('value')).toBe('2')
    expect(out(s).textContent).toBe('2')
    expect(handler).toHaveBeenCalledWith({ value: 2 })
  })

  it('disables − at min and emits nothing on click', () => {
    const s = make({ value: '0' })
    const handler = vi.fn()
    s.addEventListener('change', handler)
    expect(dec(s).disabled).toBe(true)
    dec(s).click()
    expect(handler).not.toHaveBeenCalled()
    expect(value(s)).toBe(0)
  })

  it('disables + at max', () => {
    const s = make({ value: '3', max: '3' })
    expect(inc(s).disabled).toBe(true)
    expect(dec(s).disabled).toBe(false)
  })

  it('clamps out-of-range values, property and attribute, non-numeric to min', () => {
    const s = make({ value: '500', min: '1', max: '10' })
    expect(value(s)).toBe(10)
    s.setAttribute('value', '-4')
    expect(value(s)).toBe(1)
    ;(s as HTMLElement & { value: number }).value = 42
    expect(value(s)).toBe(10)
    expect(s.getAttribute('value')).toBe('10')
    s.setAttribute('value', 'abc')
    expect(value(s)).toBe(1)
    expect(out(s).textContent).toBe('1')
  })

  it('does not emit change on programmatic value set', () => {
    const s = make()
    const handler = vi.fn()
    s.addEventListener('change', handler)
    ;(s as HTMLElement & { value: number }).value = 5
    s.setAttribute('value', '6')
    expect(handler).not.toHaveBeenCalled()
    expect(out(s).textContent).toBe('6')
  })

  it('handles arrow keys from inside the stepper', () => {
    const s = make({ value: '5' })
    const handler = vi.fn()
    s.addEventListener('change', handler)
    const key = (k: string) => inc(s).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }))
    key('ArrowUp'); expect(value(s)).toBe(6)
    key('ArrowRight'); expect(value(s)).toBe(7)
    key('ArrowDown'); expect(value(s)).toBe(6)
    key('ArrowLeft'); expect(value(s)).toBe(5)
    expect(handler).toHaveBeenCalledTimes(4)
  })

  it('updates the labels when label changes and stays single after reconnect', () => {
    const s = make()
    s.setAttribute('label', 'Enfants')
    expect(inc(s).getAttribute('aria-label')).toBe('Augmenter Enfants')
    document.body.append(s)
    expect(s.querySelectorAll('button')).toHaveLength(2)
  })

  it('keeps focus inside the stepper when + reaches max', () => {
    const s = make({ value: '2', max: '3' })
    inc(s).focus()
    expect(document.activeElement).toBe(inc(s))
    inc(s).click()
    expect(inc(s).disabled).toBe(true)
    expect(s.contains(document.activeElement)).toBe(true)
    expect(document.activeElement).toBe(dec(s))
  })

  it('keeps focus inside the stepper when − reaches min', () => {
    const s = make({ value: '1', min: '0' })
    dec(s).focus()
    dec(s).click()
    expect(dec(s).disabled).toBe(true)
    expect(document.activeElement).toBe(inc(s))
  })
})
