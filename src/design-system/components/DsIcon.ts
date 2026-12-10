import { ICONS, isIconName } from './icons'

const warned = new Set<string>()

export class DsIcon extends HTMLElement {
  static observedAttributes = ['name', 'label']

  connectedCallback(): void {
    this.render()
  }

  attributeChangedCallback(): void {
    if (this.isConnected) this.render()
  }

  private render(): void {
    const name = this.getAttribute('name') ?? ''
    if (!isIconName(name)) {
      this.replaceChildren()
      if (!warned.has(name)) {
        warned.add(name)
        console.warn(`ds-icon: unknown icon "${name}"`)
      }
      return
    }
    this.innerHTML = ICONS[name]
    const svg = this.querySelector('svg')
    if (!svg) return
    svg.setAttribute('focusable', 'false')
    const label = this.getAttribute('label')
    if (label) {
      svg.setAttribute('role', 'img')
      svg.setAttribute('aria-label', label)
    } else {
      svg.setAttribute('aria-hidden', 'true')
    }
  }
}

if (!customElements.get('ds-icon')) customElements.define('ds-icon', DsIcon)

declare global {
  interface HTMLElementTagNameMap {
    'ds-icon': DsIcon
  }
}
