import './DsIcon'

let nextId = 0

function toNumber(raw: string | null, fallback: number): number {
  const n = Number(raw)
  return raw === null || raw.trim() === '' || !Number.isFinite(n) ? fallback : n
}

export class DsStepper extends HTMLElement {
  static observedAttributes = ['label', 'value', 'min', 'max']

  private readonly labelId = `ds-stepper-label-${nextId++}`
  private labelEl?: HTMLElement
  private decButton?: HTMLButtonElement
  private incButton?: HTMLButtonElement
  private output?: HTMLOutputElement
  private current = 0

  get min(): number {
    return toNumber(this.getAttribute('min'), 0)
  }

  get max(): number {
    return toNumber(this.getAttribute('max'), 99)
  }

  get value(): number {
    return this.current
  }

  set value(next: number) {
    this.setAttribute('value', String(next))
  }

  connectedCallback(): void {
    if (!this.labelEl) this.build()
    this.sync()
  }

  attributeChangedCallback(name: string): void {
    if (name === 'value' || name === 'min' || name === 'max') this.recompute(name)
    if (this.labelEl) this.sync()
  }

  private recompute(changed: string): void {
    const clamped = Math.min(this.max, Math.max(this.min, toNumber(this.getAttribute('value'), this.min)))
    this.current = clamped
    if (changed === 'value' && this.getAttribute('value') !== String(clamped) && this.hasAttribute('value')) {
      // Normalise the attribute to the clamped value (re-enters once, then stable).
      this.setAttribute('value', String(clamped))
    }
  }

  private build(): void {
    const group = document.createElement('div')
    group.className = 'ds-stepper'
    group.setAttribute('role', 'group')
    group.setAttribute('aria-labelledby', this.labelId)

    this.labelEl = document.createElement('span')
    this.labelEl.className = 'ds-stepper__label'
    this.labelEl.id = this.labelId

    this.decButton = this.makeButton('minus', -1)
    this.incButton = this.makeButton('plus', 1)

    this.output = document.createElement('output')
    this.output.className = 'ds-stepper__value'
    this.output.setAttribute('aria-live', 'polite')

    const controls = document.createElement('div')
    controls.className = 'ds-stepper__controls'
    controls.append(this.decButton, this.output, this.incButton)
    group.append(this.labelEl, controls)
    group.addEventListener('keydown', e => this.onKeydown(e))
    this.replaceChildren(group)
    this.recompute('init')
  }

  private makeButton(icon: 'minus' | 'plus', delta: number): HTMLButtonElement {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'ds-button ds-button--secondary ds-button--icon ds-stepper__button'
    const glyph = document.createElement('ds-icon')
    glyph.setAttribute('name', icon)
    b.append(glyph)
    b.addEventListener('click', () => this.step(delta))
    return b
  }

  private onKeydown(e: KeyboardEvent): void {
    const delta = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]
    if (delta === undefined) return
    e.preventDefault()
    this.step(delta)
  }

  private step(delta: number): void {
    const next = Math.min(this.max, Math.max(this.min, this.current + delta))
    if (next === this.current) return
    this.value = next
    this.dispatchEvent(new CustomEvent<{ value: number }>('change', { detail: { value: next }, bubbles: true }))
  }

  private sync(): void {
    const label = this.getAttribute('label') ?? ''
    this.labelEl!.textContent = label
    this.decButton!.setAttribute('aria-label', `Diminuer ${label}`)
    this.incButton!.setAttribute('aria-label', `Augmenter ${label}`)
    this.output!.textContent = String(this.current)
    const decOff = this.current <= this.min
    const incOff = this.current >= this.max
    // A focused button that becomes disabled loses focus; hand it to the other one.
    if (document.activeElement === this.decButton && decOff && !incOff) this.incButton!.focus()
    if (document.activeElement === this.incButton && incOff && !decOff) this.decButton!.focus()
    this.decButton!.disabled = decOff
    this.incButton!.disabled = incOff
  }
}

if (!customElements.get('ds-stepper')) customElements.define('ds-stepper', DsStepper)

declare global {
  interface HTMLElementTagNameMap {
    'ds-stepper': DsStepper
  }
}
