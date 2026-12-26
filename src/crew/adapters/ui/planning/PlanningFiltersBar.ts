import { festivalDays } from '../../../../shared/edition/editionDays'
import type { CrewView } from '../../../application/planning/CrewView'
import { todoCount, type PlanningFilters } from '../../../application/planning/filters'
import { capitalize, shortDayLabel } from '../../../application/planning/format'
import { DEFAULT_SORT, type PlanningSort } from '../../../application/planning/sorting'
import { el, icon } from '../../../../shared/ui/dom'

export const FILTERS_CHANGE = 'filters-change'
export const SORT_CHANGE = 'sort-change'

export type PlanningVue = 'posts' | 'volunteers' | 'deroule'

export interface FiltersBarState {
  view: CrewView
  filters: PlanningFilters
  vue: PlanningVue
  sort: PlanningSort
}

/** « Trier par » in each view; the Déroulé keeps the order of time. */
const SORT_OPTIONS: { [V in keyof PlanningSort]: ReadonlyArray<[PlanningSort[V], string]> } = {
  posts: [['name', 'Nom (A → Z)'], ['todo', "À compléter d'abord"]],
  volunteers: [
    ['name', 'Nom (A → Z)'],
    ['hours-asc', "Heures : moins chargé·es d'abord"],
    ['hours-desc', "Heures : plus chargé·es d'abord"],
    ['conflicts', "Conflits d'abord"],
  ],
}

let barIds = 0

/** Pressed chip: aria-pressed plus the `check` icon (the design system leaves the icon to the screen). */
/** Pressed chips always lead with the check icon; `idleIcon` (e.g. warning) only shows while unpressed. */
function setChip(chip: HTMLButtonElement, pressed: boolean, text: string, idleIcon?: string): void {
  chip.setAttribute('aria-pressed', String(pressed))
  const lead = pressed ? icon('check') : idleIcon ? icon(idleIcon) : null
  chip.replaceChildren(...(lead ? [lead] : []), text)
}

/**
 * Day chips, « À compléter (N) » chip, search field and « Trier par » menu. Emits `filters-change`
 * (detail: PlanningFilters) and `sort-change` (detail: { value }, the order chosen for the shown view);
 * the owner passes the new filters and sort back in.
 */
export class PlanningFiltersBar extends HTMLElement {
  private currentView: CrewView | null = null
  private currentFilters: PlanningFilters = { days: new Set(), todoOnly: false, search: '' }
  private dayGroup?: HTMLElement
  private todoChip?: HTMLButtonElement
  private filterGroup?: HTMLElement
  private currentVue: PlanningVue = 'posts'
  private currentSort: PlanningSort = DEFAULT_SORT
  private input?: HTMLInputElement
  private sortField?: HTMLElement
  private sortMenu?: HTMLSelectElement
  private shownVue: PlanningVue | null = null
  private shownSort = ''
  private dayNames = ''
  private readonly inputId = `planning-search-${++barIds}`
  private readonly sortId = `planning-sort-${barIds}`

  set view(view: CrewView) {
    this.currentView = view
    this.sync()
  }

  set filters(filters: PlanningFilters) {
    this.currentFilters = filters
    this.sync()
  }

  /** Several fields at once: a single sync (one « À compléter » count) per state update; a missing field stays as it is. */
  setState({ view, filters, vue, sort }: Partial<FiltersBarState>): void {
    this.currentView = view ?? this.currentView
    this.currentFilters = filters ?? this.currentFilters
    this.currentVue = vue ?? this.currentVue
    this.currentSort = sort ?? this.currentSort
    this.sync()
  }

  focusSearch(): void {
    this.input?.focus()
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

    this.sortMenu = el('select', 'ds-field__input')
    this.sortMenu.id = this.sortId
    this.sortMenu.addEventListener('change', () =>
      this.dispatchEvent(new CustomEvent<{ value: string }>(SORT_CHANGE, { detail: { value: this.sortMenu!.value } })))
    const sortLabel = el('label', 'ds-field__label', 'Trier par')
    sortLabel.htmlFor = this.sortId
    this.sortField = el('div', 'ds-field', sortLabel, this.sortMenu)

    this.replaceChildren(this.dayGroup, filterGroup, field, this.sortField)
  }

  private emit(filters: PlanningFilters): void {
    this.dispatchEvent(new CustomEvent<PlanningFilters>(FILTERS_CHANGE, { detail: filters }))
  }

  /** The options change with the view only, the choice with the view or the sort only: a new state never disturbs an open menu. */
  private syncSort(): void {
    if (!this.sortField || !this.sortMenu) return
    const vue = this.currentVue
    this.sortField.hidden = vue === 'deroule'
    if (vue === 'deroule') return
    const sort = this.currentSort[vue]
    if (vue === this.shownVue && sort === this.shownSort) return
    if (vue !== this.shownVue) {
      this.sortMenu.replaceChildren(...SORT_OPTIONS[vue].map(([value, text]) => {
        const option = el('option', undefined, text)
        option.value = value
        return option
      }))
    }
    this.sortMenu.value = sort
    this.shownVue = vue
    this.shownSort = sort
  }

  private sync(): void {
    this.syncSort()
    if (!this.dayGroup || !this.todoChip || !this.filterGroup || !this.input) return
    const view = this.currentView
    const slotDays = view?.posts.flatMap(p => p.slots.map(s => s.window.day)) ?? []
    const names = festivalDays(view?.editionDays ?? [], slotDays).map(d => d.name)
    // The Bénévoles view ignores the day and « À compléter » chips (R31); without any day the group is empty.
    this.dayGroup.hidden = this.currentVue === 'volunteers' || names.length === 0
    this.filterGroup.hidden = this.currentVue === 'volunteers'
    if (!view) return
    const filters = this.currentFilters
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
