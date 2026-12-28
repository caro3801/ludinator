import type { CrewView } from '../../../application/planning/CrewView'
import { onlyFilledSlotsHidden, type PlanningFilters } from '../../../application/planning/filters'
import { capitalize } from '../../../application/planning/format'
import { deroule, type DerouleRow } from '../../../application/planning/deroule'
import { dateOfDay, festivalDays, frenchDateLabel } from '../../../../shared/edition/editionDays'
import { el, parts, section } from '../../../../shared/ui/dom'
import { allFilled, noResult } from './noResult'

const NO_FILTERS: PlanningFilters = { days: new Set(), todoOnly: false, search: '' }

/** The running order: one section per day, one row per slot. Admin rows open the assign drawer. */
export class DerouleView extends HTMLElement {
  private currentView: CrewView | null = null
  private currentFilters: PlanningFilters = NO_FILTERS
  private isReadonly = false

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

  /** View, filters and mode at once: a single render per state update. */
  setState({ view, filters, readonly }: { view: CrewView; filters: PlanningFilters; readonly: boolean }): void {
    this.currentView = view
    this.currentFilters = filters
    this.isReadonly = readonly
    this.render()
  }

  connectedCallback(): void {
    this.classList.add('ds-sections', 'ds-sections--nested')
    this.render()
  }

  /** The current element carrying this `data-key` (`deroule:<slotId>`, `deroule:first-day`, `deroule:view`, `clear-filters`). */
  byKey(key: string): HTMLElement | null {
    if (key === 'deroule:view') return this
    return [...this.querySelectorAll<HTMLElement>('[data-key]')].find(e => e.dataset.key === key) ?? null
  }

  private render(): void {
    if (!this.isConnected || !this.currentView) return
    this.tabIndex = -1 // last focus fallback when no row and no heading is left
    const view = this.currentView
    const days = deroule(view, this.currentFilters)
    const children: Node[] = []
    if (onlyFilledSlotsHidden(view, this.currentFilters)) {
      children.push(allFilled('Voir tous les créneaux'))
    } else if (days.length === 0) {
      const anySlot = view.posts.some(p => p.slots.length > 0)
      children.push(anySlot
        ? noResult('Aucun créneau ne correspond aux filtres.', 'Effacer les filtres')
        : el('p', undefined, "Aucun créneau pour l'instant."))
    }
    const festival = festivalDays(view.editionDays, view.posts.flatMap(p => p.slots.map(s => s.window.day)))
    for (const [i, { day, rows }] of days.entries()) {
      const date = dateOfDay(festival, day)
      children.push(section(`deroule-day-${i}`,
        this.heading(capitalize(date ? frenchDateLabel(date, { year: false }) : day), children.length === 0),
        el('ul', 'ds-list', ...rows.map(row => el('li', undefined, this.row(row))))))
    }
    // Rebuilt on every state broadcast: give the focus back to the same stable key.
    const active = document.activeElement
    const focusKey = active instanceof HTMLElement && this.contains(active) ? active.dataset.key : undefined
    this.replaceChildren(...children)
    if (focusKey) this.byKey(focusKey)?.focus()
  }

  /** Headings are focusable only to take the focus back (key `deroule:first-day`) when a row has left. */
  private heading(text: string, first: boolean): HTMLElement {
    const h = el('h3', undefined, text)
    if (first) {
      h.tabIndex = -1
      h.dataset.key = 'deroule:first-day'
    }
    return h
  }

  private row(row: DerouleRow): HTMLElement {
    const hours = `${row.startTime}–${row.endTime}`
    const names = row.names.join(', ')
    const content = [parts('ds-list__title', hours, row.postName),
      ...(row.location || names ? [parts('ds-list__meta', row.location, names)] : [])]
    const item = this.isReadonly ? el('div', 'ds-list__item', ...content) : el('button', 'ds-list__item ds-list__item--open', ...content)
    item.dataset.key = `deroule:${row.slotId}`
    if (item instanceof HTMLButtonElement) {
      item.type = 'button'
      item.setAttribute('aria-label', `Affecter sur ${[hours, row.postName, row.location, names].filter(Boolean).join(', ')}`)
      item.addEventListener('click', () =>
        this.dispatchEvent(new CustomEvent('assign', { detail: { slotId: row.slotId }, bubbles: true })))
    }
    return item
  }
}

if (!customElements.get('deroule-view')) customElements.define('deroule-view', DerouleView)

declare global {
  interface HTMLElementTagNameMap {
    'deroule-view': DerouleView
  }
}
