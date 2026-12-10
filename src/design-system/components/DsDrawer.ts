import './DsIcon'

let nextId = 0

export class DsDrawer extends HTMLElement {
  static observedAttributes = ['heading']

  private readonly titleId = `ds-drawer-title-${nextId++}`
  private dialog?: HTMLDialogElement
  private titleEl?: HTMLHeadingElement
  private opener: HTMLElement | null = null
  private isOpen = false

  connectedCallback(): void {
    if (!this.dialog) this.build()
    this.sync()
  }

  attributeChangedCallback(): void {
    if (this.titleEl) this.sync()
  }

  open(opener?: HTMLElement): void {
    if (this.isOpen || !this.dialog) return
    const active = document.activeElement
    this.opener = opener ?? (active instanceof HTMLElement ? active : null)
    this.isOpen = true
    this.dialog.showModal()
  }

  close(): void {
    if (!this.isOpen || !this.dialog) return
    if (this.dialog.open) this.dialog.close() // fires native close -> finish()
    this.finish()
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
