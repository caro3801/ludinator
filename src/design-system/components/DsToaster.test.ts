import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import './DsToaster'

function make() {
  const toaster = document.createElement('ds-toaster')
  document.body.append(toaster)
  return toaster
}

const region = (t: HTMLElement) => t.querySelector('[role="status"]')!
const actionButton = (t: HTMLElement) => t.querySelector<HTMLButtonElement>('.ds-toast__action')
const toasts = (t: HTMLElement) => t.querySelectorAll('.ds-toast')

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('ds-toaster', () => {
  it('has a permanent polite live region from first connect', () => {
    const t = make()
    const r = region(t)
    expect(r.getAttribute('aria-live')).toBe('polite')
    t.show({ message: 'Poste supprimé' })
    expect(region(t)).toBe(r)
    vi.advanceTimersByTime(5000)
    expect(region(t)).toBe(r)
    expect(toasts(t).length).toBe(0)
  })

  it('does not rebuild on reconnect', () => {
    const t = make()
    const r = region(t)
    t.remove()
    document.body.append(t)
    expect(t.querySelectorAll('[role="status"]').length).toBe(1)
    expect(region(t)).toBe(r)
  })

  it('clears its timer when disconnected while a toast is shown', () => {
    const t = make()
    const onAction = vi.fn()
    t.show({ message: 'm', actionLabel: 'Annuler', onAction })
    t.remove()
    expect(vi.getTimerCount()).toBe(0)
    expect(() => vi.advanceTimersByTime(10000)).not.toThrow()
    expect(onAction).not.toHaveBeenCalled()
  })

  it('shows the message and action inside the live region', () => {
    const t = make()
    t.show({ message: 'Poste supprimé', actionLabel: 'Annuler', onAction: vi.fn() })
    expect(region(t).textContent).toContain('Poste supprimé')
    expect(actionButton(t)!.textContent).toContain('Annuler')
    expect(actionButton(t)!.type).toBe('button')
  })

  it('inserts message and label as text, never HTML', () => {
    const t = make()
    t.show({ message: '<b>x</b>', actionLabel: '<i>y</i>' })
    expect(t.querySelector('b')).toBeNull()
    expect(t.querySelector('i')).toBeNull()
    expect(region(t).textContent).toContain('<b>x</b>')
  })

  it('has no action button without actionLabel', () => {
    const t = make()
    t.show({ message: 'Info' })
    expect(actionButton(t)).toBeNull()
  })

  it('calls onAction once then removes the toast', () => {
    const t = make()
    const onAction = vi.fn()
    t.show({ message: 'Poste supprimé', actionLabel: 'Annuler', onAction })
    const b = actionButton(t)!
    b.click()
    b.click()
    expect(onAction).toHaveBeenCalledTimes(1)
    expect(toasts(t).length).toBe(0)
  })

  it('auto-dismisses after 5000ms without calling the action', () => {
    const t = make()
    const onAction = vi.fn()
    t.show({ message: 'm', actionLabel: 'Annuler', onAction })
    vi.advanceTimersByTime(4999)
    expect(toasts(t).length).toBe(1)
    vi.advanceTimersByTime(1)
    expect(toasts(t).length).toBe(0)
    expect(onAction).not.toHaveBeenCalled()
  })

  it('honours durationMs', () => {
    const t = make()
    t.show({ message: 'm', durationMs: 1000 })
    vi.advanceTimersByTime(1000)
    expect(toasts(t).length).toBe(0)
  })

  it('dismiss button closes without calling the action', () => {
    const t = make()
    const onAction = vi.fn()
    t.show({ message: 'm', actionLabel: 'Annuler', onAction })
    const close = t.querySelector<HTMLButtonElement>('.ds-toast__close')!
    expect(close.querySelector('ds-icon')!.getAttribute('label')).toBe('Fermer')
    close.click()
    expect(toasts(t).length).toBe(0)
    expect(onAction).not.toHaveBeenCalled()
  })

  it('a second show replaces the first and disables its action and timer', () => {
    const t = make()
    const first = vi.fn()
    const second = vi.fn()
    t.show({ message: 'un', actionLabel: 'Annuler', onAction: first })
    const stale = actionButton(t)!
    vi.advanceTimersByTime(4000)
    t.show({ message: 'deux', actionLabel: 'Annuler', onAction: second })
    expect(toasts(t).length).toBe(1)
    expect(region(t).textContent).toContain('deux')
    expect(region(t).textContent).not.toContain('un')
    stale.click()
    expect(first).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1500) // first timer would have fired at 5000
    expect(toasts(t).length).toBe(1)
    actionButton(t)!.click()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('pauses while hovered and restarts the full duration on leave', () => {
    const t = make()
    t.show({ message: 'm' })
    const toast = t.querySelector('.ds-toast')!
    vi.advanceTimersByTime(4000)
    toast.dispatchEvent(new Event('pointerenter'))
    vi.advanceTimersByTime(5000)
    expect(toasts(t).length).toBe(1)
    toast.dispatchEvent(new Event('pointerleave'))
    vi.advanceTimersByTime(4999)
    expect(toasts(t).length).toBe(1)
    vi.advanceTimersByTime(1)
    expect(toasts(t).length).toBe(0)
  })

  it('pauses while focus is inside and resumes on blur out', () => {
    const t = make()
    t.show({ message: 'm', actionLabel: 'Annuler' })
    actionButton(t)!.focus()
    vi.advanceTimersByTime(10000)
    expect(toasts(t).length).toBe(1)
    actionButton(t)!.blur()
    vi.advanceTimersByTime(5000)
    expect(toasts(t).length).toBe(0)
  })

  it('stays paused while hovered even after focus leaves', () => {
    const t = make()
    t.show({ message: 'm', actionLabel: 'Annuler' })
    const toast = t.querySelector('.ds-toast')!
    toast.dispatchEvent(new Event('pointerenter'))
    actionButton(t)!.focus()
    actionButton(t)!.blur()
    vi.advanceTimersByTime(10000)
    expect(toasts(t).length).toBe(1)
  })

  it('restores focus to the previously focused element after the action', () => {
    const before = document.createElement('button')
    document.body.append(before)
    before.focus()
    const t = make()
    t.show({ message: 'm', actionLabel: 'Annuler', onAction: vi.fn() })
    const b = actionButton(t)!
    b.focus()
    b.click()
    expect(document.activeElement).toBe(before)
  })
})
