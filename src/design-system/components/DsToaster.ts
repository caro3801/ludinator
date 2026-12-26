import './DsIcon'

/** Why a toast went away. */
export type ToastCloseReason = 'action' | 'dismiss' | 'replaced' | 'timeout' | 'disconnect'

export interface ToastOptions {
  message: string
  actionLabel?: string
  onAction?: () => void
  /** Only for toasts without an action: a toast with an action never times out (WCAG 2.2.1). */
  durationMs?: number
  /** Called once when the toast goes away, whatever the reason (after onAction for 'action'). */
  onClose?: (reason: ToastCloseReason) => void
  /**
   * Opt-in: instead of replacing an open action toast (its « Annuler » would be lost), it waits for that
   * toast to close, then shows. For a message without action that arrives late (asynchronous refusal), or
   * for an acknowledgement with its own action (« Léa ajouté·e » + « Voir la fiche »). Such acknowledgements
   * never pile up: a newer one takes the place of the previous one, shown or waiting.
   * By default a new toast replaces the current one at once (immediate feedback).
   */
  waitForAction?: boolean
}

const DEFAULT_DURATION_MS = 5000

const isAcknowledgement = (options: ToastOptions): boolean => Boolean(options.waitForAction && options.actionLabel)

/** `:modal` where the browser knows it; otherwise (jsdom) any open dialog counts. */
function isModal(dialog: HTMLDialogElement): boolean {
  try {
    return CSS.supports('selector(:modal)') ? dialog.matches(':modal') : dialog.open
  } catch {
    return dialog.open
  }
}

/** The modal dialog on top (the last one opened is the last in document order in practice). */
function topModalDialog(): HTMLDialogElement | undefined {
  return Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]')).filter(isModal).pop()
}

export class DsToaster extends HTMLElement {
  private region?: HTMLElement
  private current?: HTMLElement
  private onClose?: (reason: ToastCloseReason) => void
  /** The current toast has an action (« Annuler »): a `waitForAction` message waits instead of replacing it. */
  private currentHasAction = false
  /** The current toast is an acknowledgement (`waitForAction` with an action): a newer one takes its place. */
  private currentIsAcknowledgement = false
  /** `waitForAction` toasts waiting for the current action toast to close, in order; one acknowledgement at most. */
  private waiting: ToastOptions[] = []
  private timed = false
  private timer?: ReturnType<typeof setTimeout>
  private durationMs = DEFAULT_DURATION_MS
  private hovered = false
  private focused = false
  private previousFocus: HTMLElement | null = null
  private dialogObserver?: MutationObserver

  connectedCallback(): void {
    if (!this.region) this.build()
    // A modal dialog (ds-drawer) makes the rest of the page inert, whatever the z-index:
    // while one is open, the live region lives inside it so the toast stays usable.
    this.dialogObserver = new MutationObserver(records => {
      if (records.some(r => r.type === 'attributes') || !this.region!.isConnected) this.placeRegion()
    })
    this.dialogObserver.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['open'],
    })
    this.placeRegion()
  }

  disconnectedCallback(): void {
    this.dialogObserver?.disconnect()
    this.dialogObserver = undefined
    // Drop the pending toast and its timer: nothing may fire on a detached toaster.
    this.dismiss('disconnect')
    for (const options of this.waiting.splice(0)) options.onClose?.('disconnect')
    if (this.region && this.region.parentElement !== this) this.append(this.region)
  }

  show(options: ToastOptions): void {
    if (!this.region) this.build()
    const acknowledgement = isAcknowledgement(options)
    if (acknowledgement) {
      const outdated = this.waiting.filter(isAcknowledgement)
      this.waiting = this.waiting.filter(o => !isAcknowledgement(o))
      for (const old of outdated) old.onClose?.('replaced')
    }
    // Opt-in: a late message does not take the place of an open action, whose « Annuler » (and the
    // deletion committed on 'replaced') would be lost. It shows once that toast is closed.
    if (options.waitForAction && this.current && this.currentHasAction && !(acknowledgement && this.currentIsAcknowledgement)) {
      this.waiting.push(options)
      return
    }
    this.dismiss('replaced')
    if (this.isConnected) this.placeRegion()
    const { message, actionLabel, onAction, onClose, durationMs = DEFAULT_DURATION_MS } = options
    this.durationMs = durationMs
    // A toast with an action stays until it is used, dismissed or replaced (WCAG 2.2.1).
    this.timed = !actionLabel

    const toast = document.createElement('div')
    toast.className = 'ds-toast'
    const text = document.createElement('span')
    text.className = 'ds-toast__message'
    text.textContent = message
    toast.append(text)

    if (actionLabel) {
      const action = document.createElement('button')
      action.type = 'button'
      action.className = 'ds-button ds-button--ghost ds-toast__action'
      action.textContent = actionLabel
      action.addEventListener('click', () => {
        // Guarded: a replaced or already-handled toast can no longer trigger its action.
        if (this.current !== toast) return
        this.dismiss('action', onAction)
      })
      toast.append(action)
    }

    const close = document.createElement('button')
    close.type = 'button'
    close.className = 'ds-button ds-button--ghost ds-button--icon ds-toast__close'
    const icon = document.createElement('ds-icon')
    icon.setAttribute('name', 'close')
    icon.setAttribute('label', 'Fermer')
    close.append(icon)
    close.addEventListener('click', () => {
      if (this.current === toast) this.dismiss('dismiss')
    })
    toast.append(close)
    toast.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || this.current !== toast) return
      e.preventDefault()
      this.dismiss('dismiss')
    })

    // WCAG 2.2.1: the timer is paused while pointer or focus is on the toast.
    // On leave it restarts with the full duration (simple and predictable).
    toast.addEventListener('pointerenter', () => { this.hovered = true; this.syncTimer() })
    toast.addEventListener('pointerleave', () => { this.hovered = false; this.syncTimer() })
    toast.addEventListener('focusin', e => {
      const from = e.relatedTarget
      if (!this.focused && from instanceof HTMLElement && !toast.contains(from)) this.previousFocus = from
      this.focused = true
      this.syncTimer()
    })
    toast.addEventListener('focusout', e => {
      const to = e.relatedTarget
      if (to instanceof Node && toast.contains(to)) return
      this.focused = false
      this.syncTimer()
    })

    this.current = toast
    this.currentHasAction = Boolean(actionLabel)
    this.currentIsAcknowledgement = acknowledgement
    this.onClose = onClose
    this.region!.append(toast)
    this.revealFocus()
    this.syncTimer()
  }

  /** In a dialog the toast takes its height from the body (toast.css): the focused field must stay in view. */
  private revealFocus(): void {
    const active = document.activeElement
    if (!active || this.region!.contains(active) || !this.region!.closest('dialog')?.contains(active)) return
    // The whole field with its error if it fits, the control in any case. (No scrollIntoView in jsdom.)
    active.closest('.ds-field')?.scrollIntoView?.({ block: 'nearest' })
    active.scrollIntoView?.({ block: 'nearest' })
  }

  private syncTimer(): void {
    clearTimeout(this.timer)
    this.timer = undefined
    if (!this.current || !this.timed || this.hovered || this.focused) return
    this.timer = setTimeout(() => this.dismiss('timeout'), this.durationMs)
  }

  /** Single exit path: removes the toast, restores focus, then runs the callbacks once. */
  private dismiss(reason: ToastCloseReason, onAction?: () => void): void {
    clearTimeout(this.timer)
    this.timer = undefined
    const toast = this.current
    if (!toast) return
    const hadFocus = toast.contains(document.activeElement)
    const back = this.previousFocus
    const onClose = this.onClose
    this.current = undefined
    this.onClose = undefined
    this.hovered = false
    this.focused = false
    this.previousFocus = null
    this.currentHasAction = false
    this.currentIsAcknowledgement = false
    toast.remove()
    if (hadFocus && back?.isConnected) back.focus()
    onAction?.()
    onClose?.(reason)
    // Replaced: the new toast is being shown. Otherwise the next waiting message, unless a callback showed one.
    if (reason !== 'replaced' && reason !== 'disconnect' && !this.current) {
      const next = this.waiting.shift()
      if (next) this.show(next)
    }
  }

  private placeRegion(): void {
    const host = topModalDialog() ?? this
    if (this.region && this.region.parentElement !== host) host.append(this.region)
  }

  private build(): void {
    // The live region exists permanently: screen readers only announce
    // changes made inside a region that is already in the DOM.
    const region = document.createElement('div')
    region.className = 'ds-toaster__region'
    region.setAttribute('role', 'status')
    region.setAttribute('aria-live', 'polite')
    this.region = region
    this.replaceChildren(region)
  }
}

if (!customElements.get('ds-toaster')) customElements.define('ds-toaster', DsToaster)

declare global {
  interface HTMLElementTagNameMap {
    'ds-toaster': DsToaster
  }
}
