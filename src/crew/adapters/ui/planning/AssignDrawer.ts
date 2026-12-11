import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import type { CrewView } from '../../../application/planning/CrewView'
import { findSlot, slotStatus, textMatches } from '../../../application/planning/filters'
import { capitalize, formatHours } from '../../../application/planning/format'
import { pickerGroups } from '../../../application/planning/picker'
import { conflictingVolunteerId } from '../../../domain/errors/ConflictError'
import { el, field, icon, refusalMessage, shellToast, type Field } from './dom'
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
    this.flushUndos()
    this.render()
  }

  connectedCallback(): void {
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
    this.available = el('ul', 'ds-list')
    this.available.dataset.group = 'available'
    this.unavailableTitle = el('span')
    this.unavailable = el('ul', 'ds-list')
    this.details = el('details', 'ds-disclosure',
      el('summary', 'ds-disclosure__summary', icon('chevron-down'), this.unavailableTitle), this.unavailable)
    this.replaceChildren(this.summary, this.there, this.search.root, this.availableTitle, this.available, this.details)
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

    const { post, slot } = found
    const { window } = slot
    this.dispatchEvent(new CustomEvent(HEADING_CHANGE, {
      detail: { heading: `Affecter · ${post.name} ${window.startTime}–${window.endTime}` }, bubbles: true,
    }))
    const status = slotStatus(view, slotId)
    this.renderSummary(view, slotId, status.min - status.assigned, status.complete)
    this.renderGroups(view, slotId)

    if (focusKey) {
      const next = this.byKey(focusKey) ?? this.search!.control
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
    const parts = [capitalize(found.slot.window.day)]
    if (present.length > 0) parts.push(`déjà là : ${present.join(', ')}`)
    parts.push(complete ? 'complet' : `il manque ${missing}`)
    this.summary!.textContent = parts.join(' · ')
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
    this.available!.replaceChildren(...(available.length === 0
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
    return el('div', undefined, text, el('div', undefined, yes, no))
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
      }),
      err => this.refuse(err, name))
  }

  private unassign(assignmentId: string, volunteerId: string, name: string): void {
    const slotId = this.currentSlot!
    this.send('UnassignVolunteer', { assignmentId }).then(
      () => this.toast({
        message: `${name} retiré·e`,
        actionLabel: 'Annuler',
        onAction: () => { this.send('AssignVolunteer', { volunteerId, slotId }).catch(err => this.refuse(err, name)) },
      }),
      err => this.refuse(err, name))
  }

  /** The assignment may not be in the view yet: wait for the first view that has it. */
  private undoAssign(undo: Undo): void {
    this.pendingUndos.push(undo)
    this.flushUndos()
  }

  private flushUndos(): void {
    const assignments = this.currentView?.schedule?.assignments ?? []
    this.pendingUndos = this.pendingUndos.filter(u => {
      const found = assignments.find(a => a.volunteerId === u.volunteerId && a.slotId === u.slotId)
      if (!found) return true
      this.send('UnassignVolunteer', { assignmentId: found.id }).catch(err => this.refuse(err, ''))
      return false
    })
  }

  private refuse(err: unknown, name: string): void {
    const message = err instanceof Error ? err.message : String(err)
    const conflicting = conflictingVolunteerId(message)
    if (conflicting !== null) {
      const who = this.currentView?.volunteers.find(v => v.id === conflicting)?.name ?? name
      this.toast({ message: `${who} est déjà pris sur un créneau qui chevauche.` })
      return
    }
    const shown = refusalMessage(err)
    if (shown !== null) this.toast({ message: shown })
  }
}

if (!customElements.get('assign-drawer')) customElements.define('assign-drawer', AssignDrawer)

declare global {
  interface HTMLElementTagNameMap {
    'assign-drawer': AssignDrawer
  }
}
