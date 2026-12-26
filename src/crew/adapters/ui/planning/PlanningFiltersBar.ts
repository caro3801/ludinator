import { festivalDays } from '../../../../shared/edition/editionDays'
import type { CrewView } from '../../../application/planning/CrewView'
import { todoCount, type PlanningFilters } from '../../../application/planning/filters'
import { capitalize, shortDayLabel } from '../../../application/planning/format'
import { el, icon } from '../../../../shared/ui/dom'

export const FILTERS_CHANGE = 'filters-change'

let barIds = 0

/** Pressed chip: aria-pressed plus the `check` icon (the design system leaves the icon to the screen). */
/** Pressed chips always lead with the check icon; `idleIcon` (e.g. warning) only shows while unpressed. */
function setChip(chip: HTMLButtonElement, pressed: boolean, text: string, idleIcon?: string): void {
  chip.setAttribute('aria-pressed', String(pressed))
  const lead = pressed ? icon('check') : idleIcon ? icon(idleIcon) : null
  chip.replaceChildren(...(lead ? [lead] : []), text)
}

/**
 * Day chips, « À compléter (N) » chip and search field. Emits `filters-change`
 * (detail: PlanningFilters); the owner passes the new filters back in.
 */
export class PlanningFiltersBar extends HTMLElement {
  private currentView: CrewView | null = null
  private currentFilters: PlanningFilters = { days: new Set(), todoOnly: false, search: '' }
  private dayGroup?: HTMLElement
  private todoChip?: HTMLButtonElement
  private filterGroup?: HTMLElement
  private slotChipsHidden = false
  private input?: HTMLInputElement
  private dayNames = ''
  private readonly inputId = `planning-search-${++barIds}`

  set view(view: CrewView) {
    this.currentView = view
    this.sync()
  }

  /** Hides the day and « À compléter » chips (the Bénévoles view ignores them, R31); the search stays. */
  set slotFiltersHidden(hidden: boolean) {
    this.slotChipsHidden = hidden
    this.sync()
  }

  set filters(filters: PlanningFilters) {
    this.currentFilters = filters
    this.sync()
  }

  /** View and filters at once: a single sync (one « À compléter » count) per state update. */
  setState({ view, filters }: { view: CrewView; filters: PlanningFilters }): void {
    this.currentView = view
    this.currentFilters = filters
    this.sync()
  }

  connectedCallback(): void {
    this.classList.add('ds-toolbar')
    if (!this.input) this.build()
    this.sync()
  }

  private build(): void {
    this.dayGroup = el('div', 'ds-chips')
    this.dayGroup.setAttribute('role', 'group')
    this.dayGroup.setAttribute('aria-label', 'Jours')

    this.todoChip = el('button', 'ds-chip ds-chip--warning')
    this.todoChip.type = 'button'
    this.todoChip.addEventListener('click', () =>
      this.emit({ ...this.currentFilters, todoOnly: !this.currentFilters.todoOnly }))
    const filterGroup = el('div', 'ds-chips', this.todoChip)
    filterGroup.setAttribute('role', 'group')
    filterGroup.setAttribute('aria-label', 'Filtres')
    this.filterGroup = filterGroup

    this.input = el('input', 'ds-field__input')
    this.input.type = 'search'
    this.input.id = this.inputId
    this.input.addEventListener('input', () => this.emit({ ...this.currentFilters, search: this.input!.value }))
    const label = el('label', 'ds-field__label', 'Rechercher')
    label.htmlFor = this.inputId
    const field = el('div', 'ds-field', label, this.input)

    this.replaceChildren(this.dayGroup, filterGroup, field)
  }

  private emit(filters: PlanningFilters): void {
    this.dispatchEvent(new CustomEvent<PlanningFilters>(FILTERS_CHANGE, { detail: filters }))
  }

  private sync(): void {
    if (!this.dayGroup || !this.todoChip || !this.filterGroup || !this.input || !this.currentView) return
    this.dayGroup.hidden = this.slotChipsHidden
    this.filterGroup.hidden = this.slotChipsHidden
    const view = this.currentView
    const filters = this.currentFilters
    const slotDays = view.posts.flatMap(p => p.slots.map(s => s.window.day))
    const names = festivalDays(view.editionDays, slotDays).map(d => d.name)
    // Chips are kept between updates (focus stays on the clicked chip); rebuilt only if the days change.
    if (names.join('|') !== this.dayNames) {
      this.dayNames = names.join('|')
      this.dayGroup.replaceChildren(...names.map(name => {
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
      setChip(chip, filters.days.has(name), shortDayLabel(name))
    }
    setChip(this.todoChip, filters.todoOnly, `À compléter (${todoCount(view, filters)})`, 'warning')
    if (this.input.value !== filters.search) this.input.value = filters.search
  }
}

if (!customElements.get('planning-filters-bar')) customElements.define('planning-filters-bar', PlanningFiltersBar)

declare global {
  interface HTMLElementTagNameMap {
    'planning-filters-bar': PlanningFiltersBar
  }
}
