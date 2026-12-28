import './DsIcon'

export interface MenuOption { value: string; label: string }

let nextId = 0

/**
 * An icon button that opens a short menu where one choice is current (« Trier par »). The button is named by
 * `label` and the current choice; the first option is the default one: any other marks the host `data-active`.
 * Emits `change` ({ value }) when another choice is made.
 */
export class DsMenu extends HTMLElement {
  static observedAttributes = ['label', 'icon', 'hidden']

  private choices: readonly MenuOption[] = []
  private current = ''
  private built = false
  private readonly button = document.createElement('button')
  private readonly buttonIcon = document.createElement('ds-icon')
  private readonly panel = document.createElement('div')
  private readonly heading = document.createElement('p')
  private readonly list = document.createElement('div')
  private readonly onPressOutside = (e: Event): void => {
    if (!this.contains(e.target as Node)) this.close()
  }

  get options(): readonly MenuOption[] {
    return this.choices
  }

  /** The same options change nothing (an open menu stays open); others close the menu. */
  set options(next: readonly MenuOption[]) {
    const same = next.length === this.choices.length
      && next.every((o, i) => o.value === this.choices[i]!.value && o.label === this.choices[i]!.label)
    if (same) return
    this.close()
    this.choices = next
    this.list.replaceChildren(...next.map(o => this.item(o)))
    this.sync()
  }

  /** An unknown value is the first option. */
  get value(): string {
    return this.selected?.value ?? this.current
  }

  set value(next: string) {
    this.current = next
    this.sync()
  }

  get open(): boolean {
    return this.button.getAttribute('aria-expanded') === 'true'
  }

  connectedCallback(): void {
    if (!this.built) this.build()
    this.sync()
  }

  disconnectedCallback(): void {
    this.close()
  }

  attributeChangedCallback(): void {
    if (this.hidden) this.close()
    this.sync()
  }

  private get selected(): MenuOption | undefined {
    return this.choices.find(o => o.value === this.current) ?? this.choices[0]
  }

  private get items(): HTMLButtonElement[] {
    return [...this.list.children] as HTMLButtonElement[]
  }

  private build(): void {
    this.built = true
    const id = `ds-menu-${nextId++}`
    this.button.type = 'button'
    this.button.className = 'ds-menu__button'
    this.button.setAttribute('aria-haspopup', 'menu')
    this.button.setAttribute('aria-expanded', 'false')
    this.button.setAttribute('aria-controls', id)
    this.button.append(this.buttonIcon)
    this.button.addEventListener('click', () => {
      if (this.open) this.close(true)
      else this.show()
    })
    this.heading.id = `${id}-title`
    this.heading.className = 'ds-menu__title'
    this.list.id = id
    this.list.setAttribute('role', 'menu')
    this.list.setAttribute('aria-labelledby', this.heading.id)
    this.panel.className = 'ds-menu__panel'
    this.panel.hidden = true
    this.panel.append(this.heading, this.list)
    // A press on the title or the padding would take the focus out of the menu, and the keys with it.
    this.panel.addEventListener('mousedown', e => e.preventDefault())
    this.addEventListener('keydown', e => this.onKeydown(e))
    this.addEventListener('focusout', e => {
      // No related target: the window lost the focus, not the menu.
      if (e.relatedTarget && !this.contains(e.relatedTarget as Node)) this.close()
    })
    this.replaceChildren(this.button, this.panel)
  }

  private item(option: MenuOption): HTMLButtonElement {
    const item = document.createElement('button')
    item.type = 'button'
    item.className = 'ds-menu__item'
    item.value = option.value
    item.tabIndex = -1
    item.setAttribute('role', 'menuitemradio')
    const mark = document.createElement('span')
    mark.className = 'ds-menu__mark'
    const text = document.createElement('span')
    text.textContent = option.label
    item.append(mark, text)
    item.addEventListener('click', () => this.choose(option.value))
    return item
  }

  private show(): void {
    if (this.items.length === 0) return
    this.removeAttribute('data-align')
    this.panel.hidden = false
    if (this.panel.getBoundingClientRect().left < 0) this.setAttribute('data-align', 'start')
    this.button.setAttribute('aria-expanded', 'true')
    document.addEventListener('pointerdown', this.onPressOutside, true)
    this.items.find(i => i.value === this.value)!.focus()
  }

  private close(refocus = false): void {
    if (!this.open) return
    // First: hiding or focusing below fires `focusout`, which comes back here.
    this.button.setAttribute('aria-expanded', 'false')
    document.removeEventListener('pointerdown', this.onPressOutside, true)
    if (refocus) this.button.focus()
    this.panel.hidden = true
  }

  private choose(value: string): void {
    const changed = value !== this.value
    this.value = value
    this.close(true)
    if (changed) this.dispatchEvent(new CustomEvent<{ value: string }>('change', { detail: { value }, bubbles: true }))
  }

  private onKeydown(e: KeyboardEvent): void {
    if (!this.open) {
      if (e.key !== 'ArrowDown') return
      e.preventDefault()
      this.show()
      return
    }
    if (e.key === 'Escape') {
      // Ours alone: a drawer around the menu stays open.
      e.preventDefault()
      e.stopPropagation()
      this.close(true)
      return
    }
    // From the button, the browser then moves to what comes next in the page.
    if (e.key === 'Tab') return this.close(true)
    const items = this.items
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    const last = items.length - 1
    const target: number | undefined = {
      ArrowDown: index >= last ? 0 : index + 1,
      ArrowUp: index <= 0 ? last : index - 1,
      Home: 0,
      End: last,
    }[e.key]
    if (target === undefined) return
    e.preventDefault()
    items[target]!.focus()
  }

  private sync(): void {
    if (!this.built) return
    const label = this.getAttribute('label') ?? ''
    const selected = this.selected
    const name = selected ? `${label} : ${selected.label}` : label
    this.button.setAttribute('aria-label', name)
    this.button.title = name
    this.buttonIcon.setAttribute('name', this.getAttribute('icon') ?? 'chevron-down')
    this.heading.textContent = label
    this.toggleAttribute('data-active', selected !== this.choices[0])
    for (const item of this.items) {
      const on = item.value === selected?.value
      if (item.getAttribute('aria-checked') === String(on)) continue
      item.setAttribute('aria-checked', String(on))
      const check = document.createElement('ds-icon')
      check.setAttribute('name', 'check')
      item.firstElementChild!.replaceChildren(...(on ? [check] : []))
    }
  }
}

if (!customElements.get('ds-menu')) customElements.define('ds-menu', DsMenu)

declare global {
  interface HTMLElementTagNameMap {
    'ds-menu': DsMenu
  }
}
