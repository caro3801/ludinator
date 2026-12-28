import type { ProgrammeFilters } from '../../../application/programme/programmeView'
import { el, icon } from '../../../../shared/ui/dom'

export const FILTERS_CHANGE = 'filters-change'

let barIds = 0

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

/** Pressed chip: aria-pressed plus the `check` icon (the design system leaves the icon to the screen). */
function setChip(chip: HTMLButtonElement, pressed: boolean, text: string): void {
  chip.setAttribute('aria-pressed', String(pressed))
  chip.replaceChildren(...(pressed ? [icon('check')] : []), text)
}

/**
 * Programme filters: one chip per festival day (as the Crew planning) and the search field.
 * Emits `filters-change` (detail: ProgrammeFilters); the owner passes the new filters back in.
 */
export class ProgrammeFiltersBar extends HTMLElement {
  private dayNames: readonly string[] = []
  private currentFilters: ProgrammeFilters = { days: new Set(), search: '' }
  private dayGroup?: HTMLElement
  private input?: HTMLInputElement
  private renderedDays = ''
  private readonly inputId = `programme-search-${++barIds}`

  setState({ days, filters }: { days: readonly string[]; filters: ProgrammeFilters }): void {
    this.dayNames = days
    this.currentFilters = filters
    this.sync()
  }

  focusSearch(): void {
    this.input?.focus()
  }

  connectedCallback(): void {
    if (!this.input) this.build()
    this.sync()
  }

  private build(): void {
    this.classList.add('ds-toolbar')
    this.dayGroup = el('div', 'ds-chips')
    this.dayGroup.hidden = true // no day yet: an empty group would take a row of the toolbar
    this.dayGroup.setAttribute('role', 'group')
    this.dayGroup.setAttribute('aria-label', 'Jours')
    this.input = el('input', 'ds-field__input')
    this.input.type = 'search'
    this.input.id = this.inputId
    this.input.addEventListener('input', () => this.emit({ ...this.currentFilters, search: this.input!.value }))
    const label = el('label', 'ds-field__label', 'Rechercher une personne ou une activité')
    label.htmlFor = this.inputId
    this.replaceChildren(this.dayGroup, el('div', 'ds-field', label, this.input))
  }

  private emit(filters: ProgrammeFilters): void {
    this.dispatchEvent(new CustomEvent<ProgrammeFilters>(FILTERS_CHANGE, { detail: filters }))
  }

  private sync(): void {
    if (!this.dayGroup || !this.input) return
    // Chips are kept between updates (focus stays on the clicked chip); rebuilt only if the days change.
    if (this.dayNames.join('|') !== this.renderedDays) {
      this.renderedDays = this.dayNames.join('|')
      this.dayGroup.hidden = this.dayNames.length === 0
      this.dayGroup.replaceChildren(...this.dayNames.map(name => {
        const chip = el('button', 'ds-chip')
        chip.type = 'button'
        chip.dataset.day = name
        chip.setAttribute('aria-label', capitalize(name))
        chip.addEventListener('click', () => {
          const days = new Set(this.currentFilters.days)
          if (!days.delete(name)) days.add(name)
          this.emit({ ...this.currentFilters, days })
        })
        return chip
      }))
    }
    for (const chip of this.dayGroup.querySelectorAll('button')) {
      const name = chip.dataset.day!
      setChip(chip, this.currentFilters.days.has(name), capitalize(name.slice(0, 3).toLowerCase()))
    }
    if (this.input.value !== this.currentFilters.search) this.input.value = this.currentFilters.search
  }
}

if (!customElements.get('programme-filters-bar')) customElements.define('programme-filters-bar', ProgrammeFiltersBar)

declare global {
  interface HTMLElementTagNameMap {
    'programme-filters-bar': ProgrammeFiltersBar
  }
}
