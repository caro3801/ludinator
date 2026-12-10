import './DsIcon'

export interface ToastOptions {
  message: string
  actionLabel?: string
  onAction?: () => void
  durationMs?: number
}

const DEFAULT_DURATION_MS = 5000

export class DsToaster extends HTMLElement {
  private region?: HTMLElement
  private current?: HTMLElement
  private timer?: ReturnType<typeof setTimeout>
  private durationMs = DEFAULT_DURATION_MS
  private hovered = false
  private focused = false
  private previousFocus: HTMLElement | null = null

  connectedCallback(): void {
    if (!this.region) this.build()
  }

  disconnectedCallback(): void {
    // Drop the pending toast and its timer: nothing may fire on a detached toaster.
    this.dismiss()
  }

  show(options: ToastOptions): void {
    if (!this.region) this.build()
    this.dismiss()
    const { message, actionLabel, onAction, durationMs = DEFAULT_DURATION_MS } = options
    this.durationMs = durationMs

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
        this.dismiss()
        onAction?.()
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
      if (this.current === toast) this.dismiss()
    })
    toast.append(close)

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
    this.region!.append(toast)
    this.syncTimer()
  }

  private syncTimer(): void {
    clearTimeout(this.timer)
    this.timer = undefined
    if (!this.current || this.hovered || this.focused) return
    this.timer = setTimeout(() => this.dismiss(), this.durationMs)
  }

  private dismiss(): void {
    clearTimeout(this.timer)
    this.timer = undefined
    const toast = this.current
    if (!toast) return
    const hadFocus = toast.contains(document.activeElement)
    const back = this.previousFocus
    this.current = undefined
    this.hovered = false
    this.focused = false
    this.previousFocus = null
    toast.remove()
    if (hadFocus && back?.isConnected) back.focus()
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
