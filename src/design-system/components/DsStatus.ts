import './DsIcon'

const TONE_ICONS = { warning: 'warning', success: 'check', danger: 'close' } as const
type IconTone = keyof typeof TONE_ICONS

function isIconTone(tone: string): tone is IconTone {
  return Object.hasOwn(TONE_ICONS, tone)
}

export class DsStatus extends HTMLElement {
  static observedAttributes = ['tone']

  connectedCallback(): void {
    this.render()
  }

  attributeChangedCallback(): void {
    if (this.isConnected) this.render()
  }

  private render(): void {
    this.querySelector(':scope > ds-icon[data-ds-status-icon]')?.remove()
    const tone = this.getAttribute('tone') ?? ''
    if (!isIconTone(tone)) return
    const icon = document.createElement('ds-icon')
    icon.setAttribute('name', TONE_ICONS[tone])
    icon.setAttribute('data-ds-status-icon', '')
    this.prepend(icon)
  }
}

if (!customElements.get('ds-status')) customElements.define('ds-status', DsStatus)

declare global {
  interface HTMLElementTagNameMap {
    'ds-status': DsStatus
  }
}
