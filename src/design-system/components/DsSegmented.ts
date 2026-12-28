const unavailable = (option: HTMLButtonElement): boolean => option.getAttribute('aria-disabled') === 'true'

/**
 * Switch between a few views; emits `change` ({ value }). An option marked `aria-disabled="true"` by the page
 * can be reached but not chosen: using it emits `unavailable` ({ value }), for the page to say why.
 */
export class DsSegmented extends HTMLElement {
  static observedAttributes = ['label', 'value']

  private built = false
  private readonly enhanced = new WeakSet<HTMLButtonElement>()
  private readonly observer = new MutationObserver(() => {
    this.enhance()
    this.sync()
  })

  get value(): string {
    return this.getAttribute('value') ?? ''
  }

  set value(next: string) {
    this.setAttribute('value', next)
  }

  connectedCallback(): void {
    if (!this.built) this.build()
    this.enhance()
    this.sync()
    this.observer.observe(this, { childList: true })
  }

  disconnectedCallback(): void {
    this.observer.disconnect()
  }

  attributeChangedCallback(): void {
    if (this.built) this.sync()
  }

  private get options(): HTMLButtonElement[] {
    return [...this.querySelectorAll<HTMLButtonElement>(':scope > button')]
  }

  private build(): void {
    this.built = true
    this.setAttribute('role', 'radiogroup')
    this.addEventListener('keydown', e => this.onKeydown(e))
  }

  private enhance(): void {
    for (const option of this.options) {
      if (this.enhanced.has(option)) continue
      this.enhanced.add(option)
      option.type = 'button'
      option.setAttribute('role', 'radio')
      option.addEventListener('click', () => {
        if (unavailable(option)) this.dispatchEvent(new CustomEvent<{ value: string }>('unavailable', { detail: { value: option.value }, bubbles: true }))
        else this.choose(option.value)
      })
    }
  }

  private onKeydown(e: KeyboardEvent): void {
    const options = this.options
    const index = options.findIndex(o => o === document.activeElement || o.contains(e.target as Node))
    if (index < 0) return
    const last = options.length - 1
    const target: number | undefined = {
      ArrowRight: index >= last ? 0 : index + 1,
      ArrowDown: index >= last ? 0 : index + 1,
      ArrowLeft: index <= 0 ? last : index - 1,
      ArrowUp: index <= 0 ? last : index - 1,
      Home: 0,
      End: last,
    }[e.key]
    if (target === undefined) return
    e.preventDefault()
    const option = options[target]!
    option.focus()
    this.choose(option.value)
  }

  private choose(value: string): void {
    if (value === this.value || this.options.some(o => o.value === value && unavailable(o))) return
    this.value = value
    this.dispatchEvent(new CustomEvent<{ value: string }>('change', { detail: { value }, bubbles: true }))
  }

  private sync(): void {
    this.setAttribute('aria-label', this.getAttribute('label') ?? '')
    const options = this.options
    if (options.length === 0) return
    const selected = options.find(o => o.value === this.value) ?? options.find(o => !unavailable(o)) ?? options[0]!
    if (this.getAttribute('value') !== selected.value) {
      // Normalise unknown/missing values (re-enters once, then stable).
      this.setAttribute('value', selected.value)
      return
    }
    for (const option of options) {
      const on = option === selected
      option.setAttribute('aria-checked', String(on))
      option.tabIndex = on ? 0 : -1
    }
  }
}

if (!customElements.get('ds-segmented')) customElements.define('ds-segmented', DsSegmented)

declare global {
  interface HTMLElementTagNameMap {
    'ds-segmented': DsSegmented
  }
}
