import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import type { CrewView, VolunteerView } from '../../../application/planning/CrewView'
import { capitalize, formatHours } from '../../../application/planning/format'
import { hoursByVolunteer } from '../../../application/planning/volunteersView'
import { festivalDays } from '../../../../shared/edition/editionDays'
import { compareDays } from '../../../../shared/edition/dayOrder'
import { el, field, neighbourRow, parts, section, shellToast, type Field } from '../../../../shared/ui/dom'
import { MAX_PERSON_NAME_LENGTH } from '../../../../shared/text/personName'
import { refusalMessage } from './refusals'
import { unassignWithUndo, type AssignmentDeps } from './assignmentCommands'
import type { DeletionRequester } from './pendingDeletions'
import { HEADING_CHANGE } from './PostDrawer'
import { PresenceEditor } from './PresenceEditor'
import './PresenceEditor'

interface SlotEntry { assignmentId: string; slotId: string; postName: string; hours: string; day: string; start: string }

/**
 * Edits one volunteer: name (saved on blur), account link (read-only), presence per day, assigned slots
 * (removable, with an « Annuler » toast) and deletion. Re-renders keep the focused control.
 */
export class VolunteerDrawer extends HTMLElement {
  send: (action: string, payload: unknown) => Promise<unknown> = () => Promise.reject(new Error('not connected'))
  /** Injectable for tests; defaults to the shell's toaster. */
  toast: (options: ToastOptions) => void = shellToast
  deletions?: DeletionRequester

  private currentView: CrewView | null = null
  private currentId: string | null = null

  private name!: Field<HTMLInputElement>
  private account!: HTMLElement
  private presenceEditor!: PresenceEditor
  private noDays!: HTMLElement
  private slots!: HTMLElement
  private slotsHeading!: HTMLElement
  /** Assignment ids in the order last rendered, to find a neighbour when a row disappears. */
  private renderedRows: string[] = []
  private total!: HTMLElement
  private missing!: HTMLElement
  private content!: HTMLElement

  private readonly deps: AssignmentDeps = {
    send: (action, payload) => this.send(action, payload),
    toast: o => this.toast(o),
    view: () => this.currentView,
  }

  get volunteerId(): string | null { return this.currentId }

  set volunteerId(id: string | null) {
    this.build()
    this.currentId = id
    this.name.control.value = ''
    this.name.setError(null)
    this.presenceEditor.reset()
    this.refresh()
  }

  set view(view: CrewView) {
    this.currentView = view
    this.refresh()
  }

  connectedCallback(): void {
    this.refresh()
  }

  private get volunteer(): VolunteerView | null {
    return this.currentView?.volunteers.find(v => v.id === this.currentId) ?? null
  }

  private build(): void {
    if (this.content) return
    const input = el('input')
    input.type = 'text'
    input.maxLength = MAX_PERSON_NAME_LENGTH
    this.name = field('Nom', input)
    input.addEventListener('blur', () => this.saveName())
    this.account = el('p')
    this.presenceEditor = document.createElement('presence-editor')
    this.presenceEditor.onChange = (day, presence) => {
      if (this.currentId) void this.send('SetVolunteerPresence', { volunteerId: this.currentId, day, presence }).catch(err => this.refuse(err))
    }
    this.noDays = el('p', undefined, "Aucun jour de festival pour l'instant.")
    this.slotsHeading = el('h3', undefined, 'Créneaux')
    this.slotsHeading.tabIndex = -1
    this.slots = el('div')
    this.slots.dataset.list = 'slots'
    this.total = el('p')
    const del = el('button', 'ds-button ds-button--danger', 'Supprimer le bénévole')
    del.type = 'button'
    del.addEventListener('click', () => {
      const volunteer = this.volunteer
      if (volunteer) this.deletions?.request({ kind: 'volunteer', id: volunteer.id }, 'Bénévole supprimé', `${volunteer.name} non supprimé·e`)
    })
    this.missing = el('p', undefined, "Ce bénévole n'existe plus.")
    this.content = el('div', 'ds-sections',
      el('div', 'ds-stack', this.name.root),
      section('volunteer-account', el('h3', undefined, 'Compte'), this.account),
      section('volunteer-presence', el('h3', undefined, 'Présence'), this.presenceEditor, this.noDays),
      section('volunteer-slots', this.slotsHeading, el('div', 'ds-stack', this.slots, this.total)),
      el('div', 'ds-actions', del))
    this.replaceChildren(this.missing, this.content)
  }

  private saveName(): void {
    const volunteer = this.volunteer
    const name = this.name.control.value.trim()
    if (!volunteer || name === volunteer.name) return
    if (!name) return this.name.setError('Le nom est obligatoire.')
    this.send('UpdateVolunteerName', { volunteerId: volunteer.id, name }).then(
      () => this.name.setError(null),
      err => this.name.setError(refusalMessage(err)))
  }

  /** A refused presence has no field of its own: toast it (never « forbidden »), without replacing an open « Annuler ». */
  private refuse(err: unknown): void {
    const message = refusalMessage(err)
    if (message !== null) this.toast({ message, waitForAction: true })
  }

  private entries(view: CrewView, volunteerId: string): SlotEntry[] {
    const found = new Map(view.posts.flatMap(p => p.slots.map(s => [s.id, { post: p, slot: s }] as const)))
    return (view.schedule?.assignments ?? []).filter(a => a.volunteerId === volunteerId).flatMap(a => {
      const hit = found.get(a.slotId)
      if (!hit) return []
      const { day, startTime, endTime } = hit.slot.window
      return [{ assignmentId: a.id, slotId: a.slotId, day, start: startTime, postName: hit.post.name, hours: `${startTime}–${endTime}` }]
    }).sort((a, b) => compareDays(a.day, b.day) || a.start.localeCompare(b.start))
  }

  private refresh(): void {
    const view = this.currentView
    if (!view) return
    this.build()
    const volunteer = this.volunteer
    const gone = this.currentId !== null && !volunteer
    this.missing.hidden = !gone
    this.content.hidden = gone
    if (this.isConnected) this.dispatchEvent(new CustomEvent(HEADING_CHANGE, { detail: { heading: volunteer?.name ?? '' }, bubbles: true }))
    if (!volunteer) return

    if (document.activeElement !== this.name.control) this.name.control.value = volunteer.name
    const linked = view.accountLinks.some(l => l.volunteerId === volunteer.id)
    this.account.textContent = linked ? 'Relié au compte' : 'Aucun compte'

    const days = festivalDays(view.editionDays, view.posts.flatMap(p => p.slots.map(s => s.window.day)))
    this.noDays.hidden = days.length > 0
    this.presenceEditor.hidden = days.length === 0
    this.presenceEditor.days = days
    this.presenceEditor.presences = view.presences[volunteer.id] ?? {}

    this.renderSlots(view, volunteer)
  }

  private renderSlots(view: CrewView, volunteer: VolunteerView): void {
    const active = document.activeElement
    const focusKey = active instanceof HTMLElement && this.slots.contains(active) ? active.dataset.key : undefined
    const entries = this.entries(view, volunteer.id)
    const items = entries.length === 0
      ? [el('li', undefined, el('div', 'ds-list__item', 'Aucun créneau'))]
      : entries.map(entry => {
        const remove = el('button', 'ds-button ds-button--ghost', 'Retirer')
        remove.type = 'button'
        remove.dataset.key = `remove:${entry.assignmentId}`
        remove.setAttribute('aria-label', `Retirer ${entry.day} ${entry.postName} ${entry.hours}`)
        remove.addEventListener('click', () => unassignWithUndo(this.deps, {
          assignmentId: entry.assignmentId, volunteerId: volunteer.id, slotId: entry.slotId, name: volunteer.name,
        }))
        return el('li', undefined, el('div', 'ds-list__item', parts('ds-list__title', capitalize(entry.day), entry.postName, entry.hours)), remove)
      })
    this.slots.replaceChildren(el('ul', 'ds-list', ...items))
    this.total.textContent = `Total : ${formatHours(hoursByVolunteer(view).get(volunteer.id) ?? 0)}`
    const before = this.renderedRows
    this.renderedRows = entries.map(e => e.assignmentId)
    if (focusKey) this.removeFocus(focusKey, before).focus()
  }

  /** The same « Retirer », else a neighbour's, else the « Créneaux » heading (WCAG 2.4.3). */
  private removeFocus(key: string, before: readonly string[]): HTMLElement {
    const byKey = (k: string) => [...this.slots.querySelectorAll<HTMLElement>('[data-key]')].find(e => e.dataset.key === k)
    const same = byKey(key)
    if (same) return same
    const lost = key.replace(/^remove:/, '')
    const next = neighbourRow(before, lost, id => byKey(`remove:${id}`) !== undefined)
    return (next !== null ? byKey(`remove:${next}`) : undefined) ?? this.slotsHeading
  }
}

if (!customElements.get('volunteer-drawer')) customElements.define('volunteer-drawer', VolunteerDrawer)

declare global {
  interface HTMLElementTagNameMap {
    'volunteer-drawer': VolunteerDrawer
  }
}
