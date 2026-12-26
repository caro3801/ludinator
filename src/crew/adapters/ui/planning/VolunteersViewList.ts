import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import type { CrewView } from '../../../application/planning/CrewView'
import type { PlanningFilters } from '../../../application/planning/filters'
import { formatHours } from '../../../application/planning/format'
import type { VolunteerSort } from '../../../application/planning/sorting'
import { volunteersView, type VolunteerRow } from '../../../application/planning/volunteersView'
import { BulkAddVolunteers } from './BulkAddVolunteers'
import './BulkAddVolunteers'
import { el, field, shellToast, type Field } from '../../../../shared/ui/dom'
import { MAX_PERSON_NAME_LENGTH } from '../../../../shared/text/personName'
import { noResult } from './noResult'
import { refusalMessage } from './refusals'

const NO_FILTERS: PlanningFilters = { days: new Set(), todoOnly: false, search: '' }

/**
 * One row per volunteer (a button emitting `open-volunteer`, a static row when read-only), then the add
 * zones: the « Nouveau bénévole » chain field and « Coller une liste ». The add zones are built once so the
 * typed text, the focus and the open panel survive every state broadcast.
 */
export class VolunteersViewList extends HTMLElement {
  send: (action: string, payload: unknown) => Promise<unknown> = () => Promise.reject(new Error('not connected'))
  /** Injectable for tests; defaults to the shell's toaster. */
  toast: (options: ToastOptions) => void = shellToast

  private currentView: CrewView | null = null
  private currentFilters: PlanningFilters = NO_FILTERS
  private isReadonly = false
  private sort: VolunteerSort = 'name'
  private placed: 'rows' | 'rows+add' | null = null

  private readonly rows = el('div')
  private name?: Field<HTMLInputElement>
  private addZone?: HTMLElement
  private panelSlot?: HTMLElement
  private toggle?: HTMLButtonElement
  private panel?: BulkAddVolunteers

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

  /** The current element carrying this `data-key` (`volunteer:<id>`, `add-volunteer`, `clear-filters`). */
  byKey(key: string): HTMLElement | null {
    return [...this.querySelectorAll<HTMLElement>('[data-key]')].find(e => e.dataset.key === key) ?? null
  }

  private render(): void {
    const view = this.currentView
    if (!this.isConnected || !view) return
    const rows = volunteersView(view, this.currentFilters, this.sort)
    const active = document.activeElement
    const focusKey = active instanceof HTMLElement && this.rows.contains(active) ? active.dataset.key : undefined
    this.rows.replaceChildren(...(rows.length === 0
      ? [view.volunteers.length === 0
          ? el('p', undefined, "Aucun bénévole pour l'instant.")
          : noResult('Aucun bénévole ne correspond à la recherche.', 'Effacer la recherche')]
      : [el('ul', 'ds-list', ...rows.map(row => this.row(row)))]))
    if (focusKey) this.byKey(focusKey)?.focus()
    this.place()
    this.panel!.existingNames = view.volunteers.map(v => v.name)
  }

  /** The rows container is kept; the add zone is attached only while editable. */
  private place(): void {
    this.build()
    const next = this.isReadonly ? 'rows' : 'rows+add'
    if (next === this.placed) return
    this.placed = next
    this.replaceChildren(this.rows, ...(this.isReadonly ? [] : [this.addZone!]))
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

  // --- add zones ----------------------------------------------------------------------------

  private build(): void {
    if (this.addZone) return
    const input = el('input')
    input.type = 'text'
    input.dataset.key = 'add-volunteer'
    input.autocomplete = 'off'
    input.maxLength = MAX_PERSON_NAME_LENGTH
    this.name = field('Nouveau bénévole', input)
    input.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return
      e.preventDefault()
      this.addOne()
    })
    const add = el('button', 'ds-button ds-button--secondary', 'Ajouter')
    add.type = 'button'
    add.addEventListener('click', () => this.addOne())

    this.panel = document.createElement('bulk-add-volunteers')
    this.panel.send = (action, payload) => this.send(action, payload)
    this.panel.toast = o => this.toast(o)
    this.panelSlot = el('div')
    this.toggle = el('button', 'ds-list__add', 'Coller une liste')
    this.toggle.type = 'button'
    this.toggle.setAttribute('aria-expanded', 'false')
    this.toggle.addEventListener('click', () => this.togglePanel())
    this.addZone = el('div', 'ds-stack', this.name.root, add, el('ul', 'ds-list', el('li', undefined, this.toggle)), this.panelSlot)
  }

  private addOne(): void {
    const { control, setError } = this.name!
    const name = control.value.trim()
    if (name === '') return
    control.value = ''
    control.focus()
    this.send('CreateVolunteer', { name }).then(
      () => setError(null),
      err => {
        setError(refusalMessage(err))
        if (control.value === '') control.value = name
      })
  }

  private togglePanel(): void {
    const open = this.toggle!.getAttribute('aria-expanded') !== 'true'
    this.toggle!.setAttribute('aria-expanded', String(open))
    this.panelSlot!.replaceChildren(...(open ? [this.panel!] : []))
    if (open) this.panel!.focusInput()
  }
}

if (!customElements.get('volunteers-view-list')) customElements.define('volunteers-view-list', VolunteersViewList)

declare global {
  interface HTMLElementTagNameMap {
    'volunteers-view-list': VolunteersViewList
  }
}
