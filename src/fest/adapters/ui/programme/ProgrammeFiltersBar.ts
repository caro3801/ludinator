import type { ProgrammeFilters } from '../../../application/programme/programmeView'
import { el } from '../../../../shared/ui/dom'
import { dayChips, searchBox, type DayChips } from '../../../../shared/ui/filters'

export const FILTERS_CHANGE = 'filters-change'

/**
 * Programme filters: the festival days in one block (as the Crew planning) and the search field.
 * Emits `filters-change` (detail: ProgrammeFilters); the owner passes the new filters back in.
 */
export class ProgrammeFiltersBar extends HTMLElement {
  private dayNames: readonly string[] = []
  private currentFilters: ProgrammeFilters = { days: new Set(), search: '' }
  private days?: DayChips
  private input?: HTMLInputElement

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
    this.days = dayChips(days => this.emit({ ...this.currentFilters, days }))
    const search = searchBox('Rechercher une personne ou une activité', 'Personne ou activité',
      text => this.emit({ ...this.currentFilters, search: text }))
    this.input = search.input
    this.replaceChildren(this.days.root, el('div', 'ds-toolbar__search', search.root))
  }

  private emit(filters: ProgrammeFilters): void {
    this.dispatchEvent(new CustomEvent<ProgrammeFilters>(FILTERS_CHANGE, { detail: filters }))
  }

  private sync(): void {
    if (!this.days || !this.input) return
    this.days.sync(this.dayNames, this.currentFilters.days)
    if (this.input.value !== this.currentFilters.search) this.input.value = this.currentFilters.search
  }
}

if (!customElements.get('programme-filters-bar')) customElements.define('programme-filters-bar', ProgrammeFiltersBar)

declare global {
  interface HTMLElementTagNameMap {
    'programme-filters-bar': ProgrammeFiltersBar
  }
}
