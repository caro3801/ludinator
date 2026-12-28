import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import type { CrewView } from '../../../application/planning/CrewView'
import { findSlot, slotStatus, textMatches } from '../../../application/planning/filters'
import { capitalize, formatHours } from '../../../application/planning/format'
import { pickerGroups } from '../../../application/planning/picker'
import { el, field, icon, parts, section, shellToast, type Field } from '../../../../shared/ui/dom'
import { refuseAssignment, unassignWithUndo, type AssignmentDeps } from './assignmentCommands'
import { CLEAR_FILTERS, noResult } from './noResult'
import { HEADING_CHANGE } from './PostDrawer'

/** Fired once when the slot goes from « il manque quelqu'un » to « complet ». */
export const ASSIGN_COMPLETE = 'assign-complete'

interface Undo { volunteerId: string; slotId: string }

/**
 * Picks who works a slot: people already there (removable), available people sorted by hours,
 * a collapsed « Indisponibles » group (forced assignment after an in-place confirmation; busy people
 * are shown but disabled). Receives every new view; the search input and the disclosure are built
 * once so focus and open state survive.
 */
export class AssignDrawer extends HTMLElement {
  send: (action: string, payload: unknown) => Promise<unknown> = () => Promise.reject(new Error('not connected'))
  /** Injectable for tests; defaults to the shell's toaster. */
  toast: (options: ToastOptions) => void = shellToast

  private currentView: CrewView | null = null
  private currentSlot: string | null = null
  private wasComplete: boolean | null = null
  private confirming: string | null = null
  private query = ''
  private pendingUndos: Undo[] = []

  private search?: Field<HTMLInputElement>
  private summary?: HTMLElement
  private there?: HTMLElement
  private availableTitle?: HTMLElement
  private available?: HTMLElement
  /** Stands for the available list when the search hides everyone in it. */
  private noMatch?: HTMLElement
  private details?: HTMLDetailsElement
  private unavailableTitle?: HTMLElement
  private unavailable?: HTMLElement

  set slotId(id: string) {
    this.currentSlot = id
    this.wasComplete = null
    this.confirming = null
    this.query = ''
    if (this.search) this.search.control.value = ''
    if (this.details) this.details.open = false
    this.render()
  }

  set view(view: CrewView) {
    this.currentView = view
    // Annuler is offered after the ack: a view arriving now without the assignment means it is gone.
    this.flushUndos(true)
    this.render()
  }

  connectedCallback(): void {
    this.classList.add('ds-sections')
    this.render()
  }

  private build(): void {
    const input = el('input')
    input.type = 'search'
    this.search = field('Rechercher un bénévole', input)
    input.addEventListener('input', () => { this.query = input.value; this.render() })
    this.summary = el('p')
    this.there = el('ul', 'ds-list')
    this.availableTitle = el('h3')
    this.availableTitle.tabIndex = -1
    this.available = el('ul', 'ds-list')
    this.available.dataset.group = 'available'
    this.noMatch = el('div')
    this.noMatch.addEventListener(CLEAR_FILTERS, e => {
      e.stopPropagation()
      this.clearSearch()
    })
    this.unavailableTitle = el('span')
    this.unavailable = el('ul', 'ds-list')
    this.details = el('details', 'ds-disclosure',
      el('summary', 'ds-disclosure__summary', icon('chevron-down'), this.unavailableTitle), this.unavailable)
    this.replaceChildren(
      el('div', 'ds-stack', this.summary, this.there),
      section('assign-available', this.availableTitle, this.search.root, this.available, this.noMatch),
      this.details)
  }

  private clearSearch(): void {
    this.query = ''
    this.search!.control.value = ''
    this.render()
    this.search!.control.focus()
  }

  private render(): void {
    const view = this.currentView
    const slotId = this.currentSlot
    if (!view || !slotId || !this.isConnected) return
    const found = findSlot(view, slotId)
    if (!found) return
    if (!this.search) this.build()
    const active = document.activeElement
    const focusKey = active instanceof HTMLElement && this.contains(active) ? active.dataset.key : undefined
    const focusGroup = focusKey ? [this.there, this.available, this.unavailable].find(g => g?.contains(active)) : undefined

    const { post, slot } = found
    const { window } = slot
    this.dispatchEvent(new CustomEvent(HEADING_CHANGE, {
      detail: { heading: `Affecter : ${post.name} ${window.startTime}–${window.endTime}` }, bubbles: true,
    }))
    const status = slotStatus(view, slotId)
    this.renderSummary(view, slotId, status.min - status.assigned, status.complete)
    this.renderGroups(view, slotId)

    if (focusKey) {
      // Never back to the search input (a mobile keyboard would pop up): the same group's first row,
      // else the « Disponibles » heading.
      const next = this.byKey(focusKey) ?? focusGroup?.querySelector<HTMLElement>('button') ?? this.availableTitle!
      if (document.activeElement !== next) next.focus()
    }
    const previous = this.wasComplete
    this.wasComplete = status.complete
    if (previous === false && status.complete) {
      this.dispatchEvent(new CustomEvent(ASSIGN_COMPLETE, { detail: { slotId }, bubbles: true }))
    }
  }

  private byKey(key: string): HTMLElement | null {
    return [...this.querySelectorAll<HTMLElement>('[data-key]')].find(e => e.dataset.key === key) ?? null
  }

  private renderSummary(view: CrewView, slotId: string, missing: number, complete: boolean): void {
    const found = findSlot(view, slotId)!
    const names = new Map(view.volunteers.map(v => [v.id, v.name]))
    const assignments = (view.schedule?.assignments ?? []).filter(a => a.slotId === slotId)
    const present = assignments.map(a => names.get(a.volunteerId)).filter((n): n is string => n !== undefined)
    const facts = [capitalize(found.slot.window.day)]
    if (present.length > 0) facts.push(`déjà là : ${present.join(', ')}`)
    facts.push(complete ? 'complet' : `il manque ${missing}`)
    this.summary!.replaceChildren(parts('', ...facts))
    this.there!.replaceChildren(...assignments.flatMap(a => {
      const name = names.get(a.volunteerId)
      if (name === undefined) return []
      const remove = el('button', 'ds-button ds-button--ghost', 'Retirer')
      remove.type = 'button'
      remove.dataset.key = `remove:${a.volunteerId}`
      remove.setAttribute('aria-label', `Retirer ${name}`)
      remove.addEventListener('click', () => this.unassign(a.id, a.volunteerId, name))
      return [el('li', undefined, el('div', 'ds-list__item', el('span', 'ds-list__title', name)), remove)]
    }))
  }

  private renderGroups(view: CrewView, slotId: string): void {
    const groups = pickerGroups(view, slotId)
    const match = (g: { name: string }) => textMatches(this.query, g.name)
    const available = groups.available.filter(match)
    const unavailable = groups.unavailable.filter(match)
    const busy = groups.busy.filter(match)
    if (this.confirming && !unavailable.some(u => u.id === this.confirming)) this.confirming = null

    this.availableTitle!.textContent = `Disponibles (${available.length})`
    const hiddenBySearch = available.length === 0 && groups.available.length > 0
    this.available!.hidden = hiddenBySearch
    this.noMatch!.hidden = !hiddenBySearch
    this.noMatch!.replaceChildren(...(hiddenBySearch
      // Someone found under « Indisponibles », or already on the slot, does exist.
      ? [noResult(view.volunteers.some(match) ? 'Personne de disponible ne correspond à la recherche.' : 'Personne ne correspond à la recherche.', 'Effacer la recherche')]
      : []))
    this.available!.replaceChildren(...(groups.available.length === 0
      ? [el('li', undefined, el('div', 'ds-list__item', 'Personne de disponible.'))]
      : available.map(p => el('li', undefined, this.assignButton(p.id, p.name, 'assign', formatHours(p.hours), `Affecter ${p.name}`)))))

    this.unavailableTitle!.textContent = `Indisponibles (${unavailable.length + busy.length})`
    this.details!.hidden = unavailable.length + busy.length === 0
    this.unavailable!.replaceChildren(
      ...unavailable.map(p => {
        const force = this.assignButton(p.id, p.name, 'force', p.reason, `Affecter ${p.name} quand même`, () => this.confirm(p.id))
        return el('li', undefined, force, ...(this.confirming === p.id ? [this.confirmation(p)] : []))
      }),
      ...busy.map(p => {
        const row = el('div', 'ds-list__item', el('span', 'ds-list__title', p.name), el('span', 'ds-list__meta', p.reason))
        row.setAttribute('aria-disabled', 'true')
        return el('li', undefined, row)
      }))
  }

  private assignButton(id: string, name: string, kind: string, meta: string, label: string, onClick?: () => void): HTMLButtonElement {
    const b = el('button', 'ds-list__item', el('span', 'ds-list__title', name), el('span', 'ds-list__meta', meta))
    b.type = 'button'
    b.dataset.key = `${kind}:${id}`
    b.setAttribute('aria-label', label)
    b.addEventListener('click', onClick ?? (() => this.assign(id, name)))
    return b
  }

  private confirmation(p: { id: string; name: string; reason: string }): HTMLElement {
    const text = el('p', undefined, `${p.name} : ${p.reason}. Affecter quand même ?`)
    text.tabIndex = -1
    text.dataset.key = `confirm-text:${p.id}`
    const yes = el('button', 'ds-button ds-button--primary', 'Confirmer')
    yes.type = 'button'
    yes.dataset.key = `confirm:${p.id}`
    yes.addEventListener('click', () => { this.confirming = null; this.assign(p.id, p.name) })
    const no = el('button', 'ds-button ds-button--ghost', 'Annuler')
    no.type = 'button'
    no.addEventListener('click', () => {
      this.confirming = null
      this.render()
      this.byKey(`force:${p.id}`)?.focus()
    })
    return el('div', 'ds-stack', text, el('div', 'ds-actions', yes, no))
  }

  private confirm(id: string): void {
    this.confirming = id
    this.render()
    this.byKey(`confirm-text:${id}`)?.focus()
  }

  // --- commands -----------------------------------------------------------------------------

  private assign(volunteerId: string, name: string): void {
    const slotId = this.currentSlot!
    this.send('AssignVolunteer', { volunteerId, slotId }).then(
      () => this.toast({
        message: `${name} affecté·e`,
        actionLabel: 'Annuler',
        onAction: () => this.undoAssign({ volunteerId, slotId }),
        // Replacing an open « Annuler » would send the deletion it can still cancel.
        waitForAction: true,
      }),
      err => this.refuse(err, name))
  }

  private unassign(assignmentId: string, volunteerId: string, name: string): void {
    unassignWithUndo(this.deps, { assignmentId, volunteerId, slotId: this.currentSlot!, name })
  }

  /** The assignment may not be in the view yet: wait for the next view, and drop the undo if it lacks it. */
  private undoAssign(undo: Undo): void {
    this.pendingUndos.push(undo)
    this.flushUndos(false)
  }

  private flushUndos(dropMissing: boolean): void {
    const assignments = this.currentView?.schedule?.assignments ?? []
    this.pendingUndos = this.pendingUndos.filter(u => {
      const found = assignments.find(a => a.volunteerId === u.volunteerId && a.slotId === u.slotId)
      if (!found) return !dropMissing
      this.send('UnassignVolunteer', { assignmentId: found.id }).catch(err => this.refuse(err, ''))
      return false
    })
  }

  private refuse(err: unknown, name: string): void {
    refuseAssignment(this.deps, err, name)
  }

  private readonly deps: AssignmentDeps = {
    send: (action, payload) => this.send(action, payload),
    toast: o => this.toast(o),
    view: () => this.currentView,
  }
}

if (!customElements.get('assign-drawer')) customElements.define('assign-drawer', AssignDrawer)

declare global {
  interface HTMLElementTagNameMap {
    'assign-drawer': AssignDrawer
  }
}
