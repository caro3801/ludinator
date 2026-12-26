import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import './DsToaster'
import './DsDrawer'

function make() {
  const toaster = document.createElement('ds-toaster')
  document.body.append(toaster)
  return toaster
}

const region = (t: HTMLElement) => t.querySelector('[role="status"]')!
const actionButton = (t: HTMLElement) => t.querySelector<HTMLButtonElement>('.ds-toast__action')
const toasts = (t: HTMLElement) => t.querySelectorAll('.ds-toast')
const closeButton = (t: HTMLElement) => t.querySelector<HTMLButtonElement>('.ds-toast__close')!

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
    const onClose = vi.fn()
    t.show({ message: 'm', onClose })
    t.remove()
    expect(vi.getTimerCount()).toBe(0)
    expect(() => vi.advanceTimersByTime(10000)).not.toThrow()
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledWith('disconnect')
  })

  it('reports disconnect for an action toast and never calls its action', () => {
    const t = make()
    const onAction = vi.fn()
    const onClose = vi.fn()
    t.show({ message: 'm', actionLabel: 'Annuler', onAction, onClose })
    t.remove()
    expect(onAction).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledWith('disconnect')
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

  it('calls onAction once, removes the toast, then reports the action', () => {
    const t = make()
    const onAction = vi.fn()
    t.show({ message: 'Poste supprimé', actionLabel: 'Annuler', onAction })
    const b = actionButton(t)!
    b.click()
    b.click()
    expect(onAction).toHaveBeenCalledTimes(1)
    expect(toasts(t).length).toBe(0)
  })

  it('reports the action through onClose after onAction, once', () => {
    const t = make()
    const calls: string[] = []
    t.show({
      message: 'm',
      actionLabel: 'Annuler',
      onAction: () => calls.push('action'),
      onClose: reason => calls.push(`close:${reason}`),
    })
    actionButton(t)!.click()
    actionButton(t)?.click()
    expect(calls).toEqual(['action', 'close:action'])
  })

  it('a toast without action auto-dismisses after 5000ms and reports a timeout', () => {
    const t = make()
    const onClose = vi.fn()
    t.show({ message: 'm', onClose })
    vi.advanceTimersByTime(4999)
    expect(toasts(t).length).toBe(1)
    expect(onClose).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(toasts(t).length).toBe(0)
    expect(onClose).toHaveBeenCalledWith('timeout')
  })

  it('a toast with an action never auto-dismisses (WCAG 2.2.1)', () => {
    const t = make()
    const onAction = vi.fn()
    const onClose = vi.fn()
    t.show({ message: 'm', actionLabel: 'Annuler', onAction, onClose, durationMs: 1000 })
    expect(vi.getTimerCount()).toBe(0)
    vi.advanceTimersByTime(600_000)
    expect(toasts(t).length).toBe(1)
    expect(onAction).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('Escape inside the toast dismisses it and restores focus', () => {
    const before = document.createElement('button')
    document.body.append(before)
    before.focus()
    const t = make()
    const onAction = vi.fn()
    const onClose = vi.fn()
    t.show({ message: 'm', actionLabel: 'Annuler', onAction, onClose })
    actionButton(t)!.focus()
    actionButton(t)!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(toasts(t).length).toBe(0)
    expect(onAction).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledWith('dismiss')
    expect(document.activeElement).toBe(before)
  })

  it('other keys inside the toast do nothing', () => {
    const t = make()
    t.show({ message: 'm', actionLabel: 'Annuler' })
    actionButton(t)!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(toasts(t).length).toBe(1)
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
    const onClose = vi.fn()
    t.show({ message: 'm', actionLabel: 'Annuler', onAction, onClose })
    const close = closeButton(t)
    expect(close.querySelector('ds-icon')!.getAttribute('label')).toBe('Fermer')
    close.click()
    close.click()
    expect(toasts(t).length).toBe(0)
    expect(onAction).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledWith('dismiss')
  })

  it('a second show replaces the first, reports it replaced and disables its action', () => {
    const t = make()
    const first = vi.fn()
    const firstClose = vi.fn()
    const second = vi.fn()
    t.show({ message: 'un', actionLabel: 'Annuler', onAction: first, onClose: firstClose })
    const stale = actionButton(t)!
    t.show({ message: 'deux', actionLabel: 'Annuler', onAction: second })
    expect(firstClose).toHaveBeenCalledTimes(1)
    expect(firstClose).toHaveBeenCalledWith('replaced')
    expect(toasts(t).length).toBe(1)
    expect(region(t).textContent).toContain('deux')
    expect(region(t).textContent).not.toContain('un')
    stale.click()
    expect(first).not.toHaveBeenCalled()
    actionButton(t)!.click()
    expect(second).toHaveBeenCalledTimes(1)
    expect(firstClose).toHaveBeenCalledTimes(1)
  })

  it('by default, a message without action replaces an open action toast at once (immediate feedback)', () => {
    const t = make()
    const actionClose = vi.fn()
    t.show({ message: 'A affecté·e', actionLabel: 'Annuler', onAction: vi.fn(), onClose: actionClose })
    t.show({ message: 'B est déjà pris sur un créneau qui chevauche.' })
    expect(actionClose).toHaveBeenCalledWith('replaced')
    expect(toasts(t).length).toBe(1)
    expect(region(t).textContent).toContain('B est déjà pris')
    expect(region(t).textContent).not.toContain('A affecté·e')
  })

  it('waitForAction: the message never replaces an open action toast, it waits, then shows', () => {
    const t = make()
    const onAction = vi.fn()
    const actionClose = vi.fn()
    const infoClose = vi.fn()
    t.show({ message: 'Saisie supprimée', actionLabel: 'Annuler', onAction, onClose: actionClose })
    t.show({ message: 'Refusé', waitForAction: true, onClose: infoClose })
    expect(actionClose).not.toHaveBeenCalled()
    expect(toasts(t).length).toBe(1)
    expect(region(t).textContent).toContain('Saisie supprimée')
    expect(region(t).textContent).not.toContain('Refusé')
    vi.advanceTimersByTime(60_000)
    expect(region(t).textContent).toContain('Saisie supprimée')
    actionButton(t)!.click()
    expect(onAction).toHaveBeenCalledTimes(1)
    expect(actionClose).toHaveBeenCalledWith('action')
    expect(toasts(t).length).toBe(1)
    expect(region(t).textContent).toContain('Refusé')
    vi.advanceTimersByTime(5000)
    expect(infoClose).toHaveBeenCalledWith('timeout')
    expect(toasts(t).length).toBe(0)
  })

  it('waitForAction: shows at once when no action toast is open', () => {
    const t = make()
    const infoClose = vi.fn()
    t.show({ message: 'info', onClose: infoClose })
    t.show({ message: 'Refusé', waitForAction: true })
    expect(infoClose).toHaveBeenCalledWith('replaced')
    expect(region(t).textContent).toContain('Refusé')
  })

  it('waitForAction: waiting messages show one after another, in order, once the action toast is closed', () => {
    const t = make()
    t.show({ message: 'Entrée enregistrée', actionLabel: 'Annuler', onAction: vi.fn() })
    t.show({ message: 'un', waitForAction: true })
    t.show({ message: 'deux', waitForAction: true })
    closeButton(t).click()
    expect(region(t).textContent).toContain('un')
    expect(toasts(t).length).toBe(1)
    vi.advanceTimersByTime(5000)
    expect(region(t).textContent).toContain('deux')
    vi.advanceTimersByTime(5000)
    expect(toasts(t).length).toBe(0)
  })

  it('waitForAction: an action toast still replaces an action toast; a waiting message waits for the new one', () => {
    const t = make()
    const firstClose = vi.fn()
    t.show({ message: 'un', actionLabel: 'Annuler', onAction: vi.fn(), onClose: firstClose })
    t.show({ message: 'info', waitForAction: true })
    t.show({ message: 'deux', actionLabel: 'Annuler', onAction: vi.fn() })
    expect(firstClose).toHaveBeenCalledWith('replaced')
    expect(region(t).textContent).toContain('deux')
    expect(region(t).textContent).not.toContain('info')
    closeButton(t).click()
    expect(region(t).textContent).toContain('info')
  })

  it('waitForAction: a plain message shown meanwhile replaces the action toast; the waiting one follows it', () => {
    const t = make()
    t.show({ message: 'Annulable', actionLabel: 'Annuler', onAction: vi.fn() })
    t.show({ message: 'en attente', waitForAction: true })
    t.show({ message: 'tout de suite' })
    expect(region(t).textContent).toContain('tout de suite')
    expect(region(t).textContent).not.toContain('en attente')
    vi.advanceTimersByTime(5000)
    expect(region(t).textContent).toContain('en attente')
  })

  it('an action toast replaces a message without action at once', () => {
    const t = make()
    const infoClose = vi.fn()
    t.show({ message: 'info', onClose: infoClose })
    t.show({ message: 'Annulable', actionLabel: 'Annuler', onAction: vi.fn() })
    expect(infoClose).toHaveBeenCalledWith('replaced')
    expect(region(t).textContent).toContain('Annulable')
  })

  it('waitForAction with an action: waits for an open undo, then shows with its own action', () => {
    const t = make()
    const undoClose = vi.fn()
    const onAction = vi.fn()
    t.show({ message: 'Poste supprimé', actionLabel: 'Annuler', onAction: vi.fn(), onClose: undoClose })
    t.show({ message: 'Léa ajouté·e', actionLabel: 'Voir la fiche', onAction, waitForAction: true })
    expect(undoClose).not.toHaveBeenCalled()
    expect(region(t).textContent).toContain('Poste supprimé')
    expect(region(t).textContent).not.toContain('Léa')
    closeButton(t).click()
    expect(undoClose).toHaveBeenCalledWith('dismiss')
    expect(toasts(t).length).toBe(1)
    expect(region(t).textContent).toContain('Léa ajouté·e')
    // Like any toast with an action, it never times out.
    vi.advanceTimersByTime(60_000)
    actionButton(t)!.click()
    expect(onAction).toHaveBeenCalledTimes(1)
    expect(toasts(t).length).toBe(0)
  })

  it('waitForAction with an action: a newer one takes the place of the one shown (chained additions)', () => {
    const t = make()
    const firstClose = vi.fn()
    t.show({ message: 'Léa ajouté·e', actionLabel: 'Voir la fiche', onAction: vi.fn(), waitForAction: true, onClose: firstClose })
    t.show({ message: 'Tom ajouté·e', actionLabel: 'Voir la fiche', onAction: vi.fn(), waitForAction: true })
    expect(firstClose).toHaveBeenCalledWith('replaced')
    expect(region(t).textContent).toContain('Tom ajouté·e')
    expect(toasts(t).length).toBe(1)
  })

  it('waitForAction with an action: none that waits is lost, each is shown in turn with its own action', () => {
    const t = make()
    const undoTom = vi.fn()
    const closes = vi.fn()
    t.show({ message: 'Poste supprimé', actionLabel: 'Annuler', onAction: vi.fn() })
    t.show({ message: 'Tom retiré·e', actionLabel: 'Annuler', onAction: undoTom, waitForAction: true, onClose: closes })
    t.show({ message: 'Refusé', waitForAction: true, onClose: closes })
    t.show({ message: 'Léa affecté·e', actionLabel: 'Annuler', onAction: vi.fn(), waitForAction: true, onClose: closes })
    t.show({ message: 'Zoé ajouté·e', actionLabel: 'Voir la fiche', onAction: vi.fn(), waitForAction: true, onClose: closes })
    expect(closes).not.toHaveBeenCalled()
    closeButton(t).click()
    expect(region(t).textContent).toContain('Tom retiré·e')
    actionButton(t)!.click()
    expect(undoTom).toHaveBeenCalledTimes(1)
    expect(region(t).textContent).toContain('Refusé')
    vi.advanceTimersByTime(5000)
    expect(region(t).textContent).toContain('Léa affecté·e')
    closeButton(t).click()
    expect(region(t).textContent).toContain('Zoé ajouté·e')
    closeButton(t).click()
    expect(toasts(t).length).toBe(0)
    expect(closes.mock.calls.map(([reason]) => reason)).toEqual(['action', 'timeout', 'dismiss', 'dismiss'])
  })

  it('waitForAction: a newer toast goes behind those that still wait, without replacing the one shown', () => {
    const t = make()
    const tomClose = vi.fn()
    t.show({ message: 'Poste supprimé', actionLabel: 'Annuler', onAction: vi.fn() })
    t.show({ message: 'Tom retiré·e', actionLabel: 'Annuler', onAction: vi.fn(), waitForAction: true, onClose: tomClose })
    t.show({ message: 'Refusé', waitForAction: true })
    closeButton(t).click()
    t.show({ message: 'Léa affecté·e', actionLabel: 'Annuler', onAction: vi.fn(), waitForAction: true })
    expect(tomClose).not.toHaveBeenCalled()
    expect(region(t).textContent).toContain('Tom retiré·e')
    closeButton(t).click()
    t.show({ message: 'Zoé ajouté·e', waitForAction: true })
    expect(region(t).textContent).toContain('Refusé')
    vi.advanceTimersByTime(5000)
    expect(region(t).textContent).toContain('Léa affecté·e')
  })

  it('waitForAction: a refusal takes the place of an acknowledgement on screen, it is not hidden behind it', () => {
    const t = make()
    t.show({ message: 'Tom affecté·e', actionLabel: 'Annuler', onAction: vi.fn(), waitForAction: true })
    t.show({ message: 'Élodie est déjà pris', waitForAction: true })
    expect(toasts(t).length).toBe(1)
    expect(region(t).textContent).toContain('Élodie est déjà pris')
  })

  it('waitForAction: reports disconnect for the waiting messages, which never show', () => {
    const t = make()
    const infoClose = vi.fn()
    t.show({ message: 'Annulable', actionLabel: 'Annuler', onAction: vi.fn() })
    t.show({ message: 'info', waitForAction: true, onClose: infoClose })
    t.remove()
    expect(infoClose).toHaveBeenCalledTimes(1)
    expect(infoClose).toHaveBeenCalledWith('disconnect')
    document.body.append(t)
    expect(toasts(t).length).toBe(0)
  })

  it('a replaced timed toast cannot time out the next one', () => {
    const t = make()
    t.show({ message: 'un' })
    vi.advanceTimersByTime(4000)
    t.show({ message: 'deux' })
    vi.advanceTimersByTime(1500) // first timer would have fired at 5000
    expect(toasts(t).length).toBe(1)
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
    t.show({ message: 'm' })
    closeButton(t).focus()
    vi.advanceTimersByTime(10000)
    expect(toasts(t).length).toBe(1)
    closeButton(t).blur()
    vi.advanceTimersByTime(5000)
    expect(toasts(t).length).toBe(0)
  })

  it('stays paused while hovered even after focus leaves', () => {
    const t = make()
    t.show({ message: 'm' })
    const toast = t.querySelector('.ds-toast')!
    toast.dispatchEvent(new Event('pointerenter'))
    closeButton(t).focus()
    closeButton(t).blur()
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

describe('ds-toaster with an open modal ds-drawer', () => {
  // jsdom has no showModal: same minimal stand-in as DsDrawer.test.ts.
  beforeEach(() => {
    vi.useRealTimers()
    const proto = HTMLDialogElement.prototype
    if (!proto.showModal) {
      proto.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
    }
    if (!proto.close) {
      proto.close = function (this: HTMLDialogElement) {
        if (!this.hasAttribute('open')) return
        this.removeAttribute('open')
        queueMicrotask(() => this.dispatchEvent(new Event('close')))
      }
    }
  })

  const settle = () => new Promise<void>(resolve => setTimeout(resolve, 0))

  function setup() {
    const t = make()
    const drawer = document.createElement('ds-drawer')
    drawer.setAttribute('heading', 'Bar')
    document.body.append(drawer)
    return { t, drawer, dialog: drawer.querySelector('dialog')! }
  }

  it('renders its live region inside the open modal dialog (the rest of the page is inert)', () => {
    const { t, drawer, dialog } = setup()
    const r = region(t)
    drawer.open()
    t.show({ message: 'Créneau supprimé', actionLabel: 'Annuler', onAction: vi.fn() })
    const inDialog = dialog.querySelector('[role="status"]')
    expect(inDialog).toBe(r)
    expect(dialog.querySelector('.ds-toast__action')).not.toBeNull()
  })

  it('moves the region back to the toaster when the dialog closes', async () => {
    const { t, drawer, dialog } = setup()
    const r = region(t)
    drawer.open()
    t.show({ message: 'Créneau supprimé', actionLabel: 'Annuler' })
    drawer.close()
    await settle()
    expect(dialog.querySelector('[role="status"]')).toBeNull()
    expect(r.parentElement).toBe(t)
    expect(r.querySelector('.ds-toast')).not.toBeNull()
  })

  it('follows a dialog opened while a toast is already shown', async () => {
    const { t, drawer, dialog } = setup()
    t.show({ message: 'Créneau supprimé', actionLabel: 'Annuler' })
    drawer.open()
    await settle()
    expect(dialog.querySelector('.ds-toast')).not.toBeNull()
  })

  it('brings the focused field back in view: the toast takes its height from the drawer', () => {
    const { t, drawer } = setup()
    const field = document.createElement('div')
    field.className = 'ds-field'
    const input = document.createElement('input')
    field.append(input)
    drawer.body.append(field)
    drawer.open()
    input.focus()
    const scrolled: Array<[Element, unknown]> = []
    for (const e of [field, input]) e.scrollIntoView = options => { scrolled.push([e, options]) }
    t.show({ message: 'Léa ajouté·e', actionLabel: 'Voir la fiche' })
    // The whole field with its error if it fits, the control in any case.
    expect(scrolled).toEqual([[field, { block: 'nearest' }], [input, { block: 'nearest' }]])
    expect(document.activeElement).toBe(input)
  })

  it('never scrolls the page itself', () => {
    const t = make()
    const input = document.createElement('input')
    document.body.append(input)
    input.focus()
    input.scrollIntoView = vi.fn()
    t.show({ message: 'm' })
    expect(input.scrollIntoView).not.toHaveBeenCalled()
  })

  it('the action still works from inside the dialog', () => {
    const { t, drawer, dialog } = setup()
    const onAction = vi.fn()
    drawer.open()
    t.show({ message: 'm', actionLabel: 'Annuler', onAction })
    dialog.querySelector<HTMLButtonElement>('.ds-toast__action')!.click()
    expect(onAction).toHaveBeenCalledTimes(1)
    expect(dialog.open).toBe(true)
  })

  it('a disconnected toaster stops following dialogs', async () => {
    const { t, drawer, dialog } = setup()
    const r = region(t)
    t.remove()
    drawer.open()
    await settle()
    expect(dialog.contains(r)).toBe(false)
  })
})
