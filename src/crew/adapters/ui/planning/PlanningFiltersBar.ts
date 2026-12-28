import { festivalDays } from '../../../../shared/edition/editionDays'
import '../../../../design-system/components/DsMenu'
import type { DsMenu, MenuOption } from '../../../../design-system/components/DsMenu'
import type { CrewView } from '../../../application/planning/CrewView'
import { todoCount, type PlanningFilters } from '../../../application/planning/filters'
import { DEFAULT_SORT, type PlanningSort } from '../../../application/planning/sorting'
import { el } from '../../../../shared/ui/dom'
import { dayChips, searchBox, type DayChips } from '../../../../shared/ui/filters'

export const FILTERS_CHANGE = 'filters-change'
export const SORT_CHANGE = 'sort-change'

export type PlanningVue = 'posts' | 'volunteers' | 'deroule'

export interface FiltersBarState {
  view: CrewView
  filters: PlanningFilters
  vue: PlanningVue
  sort: PlanningSort
}

/** « Trier par » in each view, the default order first; the Déroulé keeps the order of time. */
const SORT_OPTIONS: { [V in keyof PlanningSort]: ReadonlyArray<MenuOption & { value: PlanningSort[V] }> } = {
  posts: [{ value: 'name', label: 'Nom (A → Z)' }, { value: 'todo', label: "À compléter d'abord" }],
  volunteers: [
    { value: 'name', label: 'Nom (A → Z)' },
    { value: 'hours-asc', label: "Moins d'heures d'abord" },
    { value: 'hours-desc', label: "Plus d'heures d'abord" },
    { value: 'conflicts', label: "Conflits d'abord" },
  ],
}

/**
 * Joined days, « À compléter » with its count, search field and « Trier par » menu. Emits `filters-change`
 * (detail: PlanningFilters) and `sort-change` (detail: { value }, the order chosen for the shown view);
 * the owner passes the new filters and sort back in.
 */
export class PlanningFiltersBar extends HTMLElement {
  private currentView: CrewView | null = null
  private currentFilters: PlanningFilters = { days: new Set(), todoOnly: false, search: '' }
  private currentVue: PlanningVue = 'posts'
  private currentSort: PlanningSort = DEFAULT_SORT
  private days?: DayChips
  private todoChip?: HTMLButtonElement
  private filterGroup?: HTMLElement
  private input?: HTMLInputElement
  private sortMenu?: DsMenu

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
    this.days = dayChips(days => this.emit({ ...this.currentFilters, days }))

    this.todoChip = el('button', 'ds-chip ds-chip--warning')
    this.todoChip.type = 'button'
    this.todoChip.addEventListener('click', () =>
      this.emit({ ...this.currentFilters, todoOnly: !this.currentFilters.todoOnly }))
    this.filterGroup = el('div', 'ds-chips', this.todoChip)
    this.filterGroup.setAttribute('role', 'group')
    this.filterGroup.setAttribute('aria-label', 'Filtres')

    const search = searchBox('Rechercher', 'Rechercher', text => this.emit({ ...this.currentFilters, search: text }))
    this.input = search.input

    this.sortMenu = el('ds-menu')
    this.sortMenu.setAttribute('label', 'Trier par')
    this.sortMenu.setAttribute('icon', 'sort')
    this.sortMenu.addEventListener('change', e => {
      e.stopPropagation() // `sort-change` says it
      this.dispatchEvent(new CustomEvent<{ value: string }>(SORT_CHANGE, { detail: { value: this.sortMenu!.value } }))
    })

    this.replaceChildren(this.days.root, this.filterGroup, el('div', 'ds-toolbar__search', search.root, this.sortMenu))
  }

  private emit(filters: PlanningFilters): void {
    this.dispatchEvent(new CustomEvent<PlanningFilters>(FILTERS_CHANGE, { detail: filters }))
  }

  private syncSort(): void {
    if (!this.sortMenu) return
    const vue = this.currentVue
    this.sortMenu.hidden = vue === 'deroule'
    if (vue === 'deroule') return
    this.sortMenu.options = SORT_OPTIONS[vue]
    this.sortMenu.value = this.currentSort[vue]
  }

  private sync(): void {
    this.syncSort()
    if (!this.days || !this.todoChip || !this.filterGroup || !this.input) return
    const view = this.currentView
    const filters = this.currentFilters
    const slotDays = view?.posts.flatMap(p => p.slots.map(s => s.window.day)) ?? []
    const names = festivalDays(view?.editionDays ?? [], slotDays).map(d => d.name)
    this.days.sync(names, filters.days)
    // The Bénévoles view ignores the days and « À compléter » (R31); without any day the group is empty.
    this.days.root.hidden = this.currentVue === 'volunteers' || names.length === 0
    this.filterGroup.hidden = this.currentVue === 'volunteers'
    if (!view) return
    this.todoChip.setAttribute('aria-pressed', String(filters.todoOnly))
    this.todoChip.replaceChildren('À compléter ', el('span', 'ds-chip__count', String(todoCount(view, filters))))
    if (this.input.value !== filters.search) this.input.value = filters.search
  }
}

if (!customElements.get('planning-filters-bar')) customElements.define('planning-filters-bar', PlanningFiltersBar)

declare global {
  interface HTMLElementTagNameMap {
    'planning-filters-bar': PlanningFiltersBar
  }
}
