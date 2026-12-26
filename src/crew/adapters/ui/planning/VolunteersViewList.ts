import type { CrewView } from '../../../application/planning/CrewView'
import type { PlanningFilters } from '../../../application/planning/filters'
import { formatHours } from '../../../application/planning/format'
import type { VolunteerSort } from '../../../application/planning/sorting'
import { volunteersView, type VolunteerRow } from '../../../application/planning/volunteersView'
import { el } from '../../../../shared/ui/dom'
import { noResult } from './noResult'

const NO_FILTERS: PlanningFilters = { days: new Set(), todoOnly: false, search: '' }

/**
 * One row per volunteer: a button emitting `open-volunteer`, or a static row when read-only.
 * Adding is in the panel the screen opens from the section header.
 */
export class VolunteersViewList extends HTMLElement {
  private currentView: CrewView | null = null
  private currentFilters: PlanningFilters = NO_FILTERS
  private isReadonly = false
  private sort: VolunteerSort = 'name'

  set view(view: CrewView) {
    this.currentView = view
    this.render()
  }

  set filters(filters: PlanningFilters) {
    this.currentFilters = filters
    this.render()
  }

  set readonly(readonly: boolean) {
    this.isReadonly = readonly
    this.render()
  }

  /** View, filters, mode and order at once: a single render per state update. */
  setState({ view, filters, readonly, sort }: { view: CrewView; filters: PlanningFilters; readonly: boolean; sort: VolunteerSort }): void {
    this.currentView = view
    this.currentFilters = filters
    this.isReadonly = readonly
    this.sort = sort
    this.render()
  }

  connectedCallback(): void {
    this.classList.add('ds-stack')
    this.render()
  }

  /** The current element carrying this `data-key` (`volunteer:<id>`, `clear-filters`). */
  byKey(key: string): HTMLElement | null {
    return [...this.querySelectorAll<HTMLElement>('[data-key]')].find(e => e.dataset.key === key) ?? null
  }

  private render(): void {
    const view = this.currentView
    if (!this.isConnected || !view) return
    const rows = volunteersView(view, this.currentFilters, this.sort)
    const active = document.activeElement
    const focusKey = active instanceof HTMLElement && this.contains(active) ? active.dataset.key : undefined
    this.replaceChildren(...(rows.length === 0
      ? [view.volunteers.length === 0
          ? el('p', undefined, "Aucun bénévole pour l'instant.")
          : noResult('Aucun bénévole ne correspond à la recherche.', 'Effacer la recherche')]
      : [el('ul', 'ds-list', ...rows.map(row => this.row(row)))]))
    if (focusKey) this.byKey(focusKey)?.focus()
  }

  private row(row: VolunteerRow): HTMLElement {
    const title = el('span', 'ds-list__title', row.name)
    const meta = el('span', 'ds-list__meta', `${formatHours(row.hours)} · ${row.presenceSummary}`)
    const children: Node[] = []
    if (this.isReadonly) {
      children.push(el('div', 'ds-list__item', title, meta))
    } else {
      const open = el('button', 'ds-list__item ds-list__item--open', title, meta)
      open.type = 'button'
      open.dataset.key = `volunteer:${row.id}`
      open.addEventListener('click', () =>
        this.dispatchEvent(new CustomEvent('open-volunteer', { detail: { volunteerId: row.id }, bubbles: true })))
      children.push(open)
    }
    if (row.conflict) {
      const status = document.createElement('ds-status')
      status.setAttribute('tone', 'danger')
      status.append(el('span', undefined, 'Conflit'))
      children.push(status)
    }
    return el('li', undefined, ...children)
  }
}

if (!customElements.get('volunteers-view-list')) customElements.define('volunteers-view-list', VolunteersViewList)

declare global {
  interface HTMLElementTagNameMap {
    'volunteers-view-list': VolunteersViewList
  }
}
