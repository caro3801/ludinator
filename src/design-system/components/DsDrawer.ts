import './DsIcon'

let nextId = 0

export class DsDrawer extends HTMLElement {
  static observedAttributes = ['heading']

  private readonly titleId = `ds-drawer-title-${nextId++}`
  private dialog?: HTMLDialogElement
  private bodyEl?: HTMLDivElement
  private titleEl?: HTMLHeadingElement
  private opener: HTMLElement | null = null
  private isOpen = false
  private readonly childObserver = new MutationObserver(() => this.adoptChildren())

  /** The dialog body: the supported place to put or replace the drawer's content. */
  get body(): HTMLElement {
    if (!this.bodyEl) this.build()
    return this.bodyEl!
  }

  connectedCallback(): void {
    if (!this.dialog) this.build()
    this.adoptChildren()
    this.childObserver.observe(this, { childList: true })
    this.sync()
  }

  disconnectedCallback(): void {
    this.childObserver.disconnect()
    // Removing an open dialog takes it out of the top layer without a close event:
    // close it ourselves so state, focus and the close event stay consistent.
    if (!this.isOpen) return
    if (this.dialog?.open) this.dialog.close()
    this.finish()
  }

  attributeChangedCallback(): void {
    if (this.titleEl) this.sync()
  }

  open(opener?: HTMLElement): void {
    if (this.isOpen || !this.dialog) return
    this.adoptChildren() // content changed since the last observer run
    const active = document.activeElement
    const from = opener ?? (active instanceof HTMLElement ? active : null)
    this.dialog.showModal()
    this.opener = from
    this.isOpen = true
  }

  close(): void {
    if (!this.isOpen || !this.dialog) return
    if (this.dialog.open) this.dialog.close() // fires native close -> finish()
    this.finish()
  }

  /**
   * Light-DOM children added to the host after build (append, innerHTML, replaceChildren)
   * belong in the body. If the internal dialog was removed, the new children replace the
   * body content and the dialog is put back.
   */
  private adoptChildren(): void {
    const dialog = this.dialog
    const body = this.bodyEl
    if (!dialog || !body) return
    const strays = Array.from(this.childNodes).filter(node => node !== dialog)
    if (dialog.parentNode !== this) {
      body.replaceChildren(...strays)
      this.append(dialog)
    } else if (strays.length > 0) {
      body.append(...strays)
    }
    this.childObserver.takeRecords() // our own moves are not new content
  }

  /** Single exit path: restores focus and emits one close event per opening. */
  private finish(): void {
    if (!this.isOpen) return
    this.isOpen = false
    const opener = this.opener
    this.opener = null
    if (opener?.isConnected) opener.focus()
    this.dispatchEvent(new CustomEvent('close', { bubbles: true }))
  }

  private build(): void {
    const dialog = document.createElement('dialog')
    dialog.className = 'ds-drawer'
    dialog.setAttribute('aria-labelledby', this.titleId)

    const header = document.createElement('div')
    header.className = 'ds-drawer__header'
    this.titleEl = document.createElement('h2')
    this.titleEl.id = this.titleId
    this.titleEl.className = 'ds-drawer__title'
    const closeButton = document.createElement('button')
    closeButton.type = 'button'
    closeButton.className = 'ds-button ds-button--ghost ds-button--icon'
    const icon = document.createElement('ds-icon')
    icon.setAttribute('name', 'close')
    icon.setAttribute('label', 'Fermer')
    closeButton.append(icon)
    closeButton.addEventListener('click', () => this.close())
    header.append(this.titleEl, closeButton)

    const body = document.createElement('div')
    body.className = 'ds-drawer__body'
    body.append(...Array.from(this.childNodes))
    this.bodyEl = body

    dialog.append(header, body)
    // Escape fires `cancel`, then the browser closes the dialog and fires `close`:
    // only the native `close` drives finish(), once the dialog is really closed.
    // A late `close` from a previous opening is ignored if the dialog was reopened.
    dialog.addEventListener('close', () => {
      if (!dialog.open) this.finish()
    })
    dialog.addEventListener('click', e => {
      if (e.target === dialog) this.close()
    })
    this.dialog = dialog
    this.replaceChildren(dialog)
  }

  private sync(): void {
    this.titleEl!.textContent = this.getAttribute('heading') ?? ''
  }
}

if (!customElements.get('ds-drawer')) customElements.define('ds-drawer', DsDrawer)

declare global {
  interface HTMLElementTagNameMap {
    'ds-drawer': DsDrawer
  }
}
