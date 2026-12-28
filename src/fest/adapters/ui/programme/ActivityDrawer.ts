import { festivalDays } from '../../../../shared/edition/editionDays'
import { shortDay } from '../../../../shared/edition/shortDay'
import { el, field, neighbourRow, section, type Field } from '../../../../shared/ui/dom'
import type { ActivityView, FestView, SlotView } from '../../../application/programme/FestView'
import { festRefusalMessage } from '../../../application/programme/festRefusals'
import { MAX_LOCATION_LENGTH } from '../../../domain/model/Activity'
import {
  activitySlotForm, parseLimit, validateActivitySlotDraft,
  type ActivitySlotDraft, type ActivitySlotErrors, type ActivitySlotForm,
} from './activitySlotForm'

/** Fired when the drawer heading changes: detail { heading }. */
export const HEADING_CHANGE = 'heading-change'

const TOO_LONG_LOCATION = `Le lieu ne doit pas dépasser ${MAX_LOCATION_LENGTH} caractères.`

/** `registrationIds`: those shown when the deletion was decided; the server refuses it if they changed since. */
export type ActivityDeletion =
  | { kind: 'activity'; id: string; registrationIds: string[] }
  | { kind: 'slot'; id: string; activityId: string; registrationIds: string[] }

export interface ActivityDeletionRequester {
  /** `refused` names the item if the server refuses: « Activité « Tournoi » non supprimée ». */
  request(item: ActivityDeletion, message: string, refused: string): void
}

type Editing = { kind: 'new' } | { kind: 'slot'; slotId: string }

const EMPTY_DRAFT: ActivitySlotDraft = { day: '', startTime: '', endTime: '', max: '', min: '' }

const slotName = (slot: SlotView): string => `${slot.day} ${slot.startTime}–${slot.endTime}`
const registrationIds = (slots: readonly SlotView[]): string[] => slots.flatMap(s => s.registrations.map(r => r.id))
const plural = (n: number, one: string, many: string): string => `${n} ${n < 2 ? one : many}`

/** « Créneau supprimé avec 3 inscriptions », or the bare message when nobody is registered. */
function deletionMessage(base: string, count: number): string {
  return count > 0 ? `${base} avec ${plural(count, 'inscription', 'inscriptions')}` : base
}

/**
 * Edits one activity (or creates it, `activityId` null): name and location (each saved on leaving the
 * field), slots with their limits (add, edit in place, delete), deletion of the activity. Deletions are
 * handed to `deletions` (deferred, with « Annuler »). The open slot form is one node per editing: a
 * broadcast that leaves the slot list unchanged does not touch it, and a list rebuild re-inserts the same node.
 */
export class ActivityDrawer extends HTMLElement {
  send: (action: string, payload: unknown) => Promise<unknown> = () => Promise.reject(new Error('not connected'))
  deletions?: ActivityDeletionRequester

  private currentView: FestView | null = null
  private days: readonly string[] = []
  private currentId: string | null = null
  /** A location sent right after the adoption, shown until the view confirms it (or the save fails). */
  private pendingLocation: string | null = null
  private adopting: { name: string; known: ReadonlySet<string> } | null = null
  private editing: Editing | null = null
  private draft: ActivitySlotDraft = { ...EMPTY_DRAFT }
  private slotErrors: ActivitySlotErrors = {}
  private openForm: ActivitySlotForm | null = null
  /** What `openForm` edits (`new` or the slot id): the same node is kept while it does not change. */
  private openFormKey: string | null = null
  /** What the slot list last showed: a broadcast that changes none of it leaves the list (and the open form) alone. */
  private slotsSignature = ''
  private lastDay = ''
  private lastName = ''
  /** Slot ids in the order last rendered, to find a neighbour when a row disappears. */
  private renderedSlots: string[] = []

  private name!: Field<HTMLInputElement>
  private location!: Field<HTMLInputElement>
  private addButton!: HTMLButtonElement
  /** What needs an existing activity: its slots and the deletion. */
  private existingOnly: HTMLElement[] = []
  private slotsEl!: HTMLElement
  private noDays!: HTMLElement
  private missing!: HTMLElement
  private content!: HTMLElement

  get activityId(): string | null { return this.currentId }

  set activityId(id: string | null) {
    this.currentId = id
    this.lastName = ''
    this.adopting = null
    this.pendingLocation = null
    this.editing = null
    this.slotErrors = {}
    this.lastDay = ''
    this.build()
    this.refresh()
  }

  set view(view: FestView) {
    this.currentView = view
    this.checkAdoption()
    this.refresh()
  }

  /** ISO dates of the festival days (from the Crew edition). */
  set editionDays(days: readonly string[]) {
    this.days = days
    this.refresh()
  }

  connectedCallback(): void {
    if (!this.content) this.build()
    this.refresh()
  }

  private get activity(): ActivityView | null {
    return this.currentId === null ? null : this.currentView?.activities.find(a => a.id === this.currentId) ?? null
  }

  private build(): void {
    const text = (label: string, hint?: string): Field<HTMLInputElement> => {
      const input = el('input')
      input.type = 'text'
      return field(label, input, hint)
    }
    this.name = text('Nom')
    this.location = text('Lieu', 'Ex. Grande tente, côté scène')
    this.name.control.addEventListener('blur', () => this.saveName())
    this.location.control.addEventListener('blur', () => this.saveLocation())

    this.slotsEl = el('div')
    this.slotsSignature = ''
    this.noDays = this.daysNotice()
    this.addButton = el('button', 'ds-button ds-button--secondary', '+ Ajouter un créneau')
    this.addButton.type = 'button'
    this.addButton.dataset.key = 'slot-add'
    this.addButton.addEventListener('click', () => this.startEditing({ kind: 'new' }))

    const deleteButton = el('button', 'ds-button ds-button--danger', "Supprimer l'activité")
    deleteButton.type = 'button'
    deleteButton.addEventListener('click', () => {
      const activity = this.activity
      if (!activity) return
      const ids = registrationIds(activity.slots)
      this.deletions?.request({ kind: 'activity', id: activity.id, registrationIds: ids },
        deletionMessage('Activité supprimée', ids.length), `Activité « ${activity.name} » non supprimée`)
    })

    this.missing = el('p', undefined, "Cette activité n'existe plus.")
    this.existingOnly = [
      section('activity-slots', el('h3', undefined, 'Créneaux'), el('div', 'ds-stack', this.slotsEl, this.noDays, this.addButton)),
      el('div', 'ds-actions', deleteButton),
    ]
    this.content = el('div', 'ds-sections',
      el('div', 'ds-stack', this.name.root, this.location.root),
      ...this.existingOnly)
    this.replaceChildren(this.missing, this.content)
  }

  // --- fields -------------------------------------------------------------------------------

  private async run(target: Field, command: Promise<unknown>): Promise<boolean> {
    try {
      await command
      target.setError(null)
      return true
    } catch (err) {
      target.setError(festRefusalMessage(err))
      return false
    }
  }

  private saveName(): void {
    const name = this.name.control.value.trim()
    const activity = this.activity
    if (!activity) {
      if (!name || this.adopting || this.currentId !== null) return
      this.create(name)
    } else if (name !== activity.name) {
      if (!name) return this.name.setError('Le nom est obligatoire.')
      void this.run(this.name, this.send('UpdateActivityName', { activityId: activity.id, name }))
    }
  }

  private create(name: string): void {
    const location = this.location.control.value.trim()
    if (location.length > MAX_LOCATION_LENGTH) return this.location.setError(TOO_LONG_LOCATION)
    this.adopting = { name, known: new Set((this.currentView?.activities ?? []).map(a => a.id)) }
    void this.run(this.name, this.send('CreateActivity', location ? { name, location } : { name }))
      .then(ok => { if (!ok) this.adopting = null; else this.checkAdoption(); this.refresh() })
  }

  /** The new activity appears in a later view: take its id (an activity that already had the name is not it). */
  private checkAdoption(): void {
    if (!this.adopting) return
    const { name, known } = this.adopting
    const created = this.currentView?.activities.find(a => a.name === name && !known.has(a.id))
    if (!created) return
    this.currentId = created.id
    this.adopting = null
    // A location typed while the creation was in flight was not saved (no activity yet): save it now.
    this.saveLocation(true)
  }

  private saveLocation(keepShown = false): void {
    const activity = this.activity
    const location = this.location.control.value.trim()
    if (!activity || location === (activity.location ?? '')) return
    if (location.length > MAX_LOCATION_LENGTH) return this.location.setError(TOO_LONG_LOCATION)
    if (keepShown) this.pendingLocation = location
    void this.run(this.location, this.send('UpdateActivityLocation', { activityId: activity.id, location: location || null }))
      .then(ok => { if (!ok && this.pendingLocation === location) { this.pendingLocation = null; this.refresh() } })
  }

  // --- slots --------------------------------------------------------------------------------

  private get festivalDays() {
    return festivalDays(this.days, [])
  }

  /** Slots only sit on festival days: without any, the slot form gives way to this notice. */
  private get noFestivalDays(): boolean {
    return this.days.length === 0
  }

  private daysNotice(): HTMLElement {
    const link = el('a', 'ds-button ds-button--secondary', "Configurer l'édition")
    link.href = '/admin.html#edition'
    const notice = el('section', 'ds-notice ds-notice--info',
      el('p', 'ds-notice__body', "Indique d'abord les jours du festival."),
      el('div', 'ds-notice__actions', link))
    notice.hidden = true
    return notice
  }

  private startEditing(editing: Editing): void {
    const slot = editing.kind === 'slot' ? this.activity?.slots.find(s => s.id === editing.slotId) : undefined
    this.editing = editing
    this.slotErrors = {}
    this.openForm = null
    this.draft = slot
      ? { day: slot.day, startTime: slot.startTime, endTime: slot.endTime, max: slot.max === null ? '' : String(slot.max), min: slot.min === null ? '' : String(slot.min) }
      : { ...EMPTY_DRAFT, day: this.lastDay }
    this.renderSlots()
    this.slotsEl.querySelector<HTMLElement>('[data-key="slot-field:day"]')?.focus()
  }

  private stopEditing(focusKey: string): void {
    this.editing = null
    this.slotErrors = {}
    this.openForm = null
    this.renderSlots(focusKey)
  }

  private async submitSlot(): Promise<void> {
    const activity = this.activity
    const editing = this.editing
    if (!activity || !editing) return
    const day = this.draft.day.trim()
    const { startTime, endTime } = this.draft
    const invalid = validateActivitySlotDraft({ ...this.draft, day })
    if (Object.keys(invalid).length > 0) return this.showSlotErrors(invalid)
    const limits = { min: parseLimit(this.draft.min), max: parseLimit(this.draft.max) }
    // One command per form: offline the promise waits for the reconnection, a second tap must not duplicate the slot.
    const form = this.openForm
    form?.setSaving(true)
    const command = editing.kind === 'new'
      ? this.send('AddSlotToActivity', { activityId: activity.id, day, startTime, endTime, ...limits })
      : this.send('UpdateSlotInActivity', { activityId: activity.id, slotId: editing.slotId, day, startTime, endTime, ...limits })
    try {
      await command
    } catch (err) {
      form?.setSaving(false)
      if (form !== this.openForm) return
      return this.showSlotErrors(this.slotRefusal(err))
    }
    form?.setSaving(false)
    if (form !== this.openForm) return // closed (or another one opened) meanwhile
    if (editing.kind === 'new') this.lastDay = day
    this.stopEditing(editing.kind === 'new' ? 'slot-add' : `slot-edit:${editing.slotId}`)
  }

  /** Keeps the form node: the permanent live regions change text in place, so they are announced. */
  private showSlotErrors(errors: ActivitySlotErrors): void {
    this.slotErrors = errors
    this.openForm?.setErrors(errors)
    this.openForm?.focusError()
  }

  /** A refusal under the field it is about, else under Jour. */
  private slotRefusal(err: unknown): ActivitySlotErrors {
    const message = festRefusalMessage(err)
    if (message === null) return {}
    const raw = err instanceof Error ? err.message : String(err)
    return /max below registered count/i.test(raw) ? { max: message } : { day: message }
  }

  private renderSlots(focusKey?: string): void {
    const active = document.activeElement
    const keep = focusKey ?? (active instanceof HTMLElement && this.slotsEl.contains(active) ? active.dataset.key : undefined)
    const activity = this.activity
    const slots = activity?.slots ?? []
    if (this.editing?.kind === 'slot' && !slots.some(s => s.id === (this.editing as { slotId: string }).slotId)) this.editing = null
    if (this.noFestivalDays) this.editing = null
    this.noDays.hidden = !this.noFestivalDays
    this.addButton.hidden = this.editing?.kind === 'new' || this.noFestivalDays
    const signature = JSON.stringify([activity?.id ?? null, slots.map(s => [s.id, slotName(s), s.max]), this.editingKey,
      this.noFestivalDays, this.festivalDays.map(d => d.name)])
    if (focusKey === undefined && signature === this.slotsSignature && (this.editing === null || this.openForm !== null)) {
      this.openForm?.setWarning(this.slotWarning())
      return
    }
    this.slotsSignature = signature
    const rows = slots.map(slot => this.slotRow(slot))
    const form = this.editing?.kind === 'new' ? el('li', undefined, this.form('Ajouter')) : null
    this.slotsEl.replaceChildren(el('ul', 'ds-list', ...(rows.length || form
      ? [...rows, ...(form ? [form] : [])]
      : [el('li', undefined, el('div', 'ds-list__item', 'Aucun créneau'))])))
    const before = this.renderedSlots
    this.renderedSlots = slots.map(s => s.id)
    if (keep) {
      const target = this.byKey(keep) ?? this.slotFallback(keep, before)
      if (target && target !== document.activeElement) target.focus()
    }
  }

  private byKey(key: string): HTMLElement | null {
    return [...this.querySelectorAll<HTMLElement>('[data-key]')].find(e => e.dataset.key === key) ?? null
  }

  /** A deleted slot row hands the focus to a neighbour's « Modifier », else to « + Ajouter un créneau » (WCAG 2.4.3). */
  private slotFallback(key: string, before: readonly string[]): HTMLElement | null {
    const lost = /^slot-(?:del|edit):(.+)$/.exec(key)?.[1]
    if (lost === undefined) return null
    const next = neighbourRow(before, lost, id => this.byKey(`slot-edit:${id}`) !== null)
    return next !== null ? this.byKey(`slot-edit:${next}`) : this.addButton
  }

  private get editingKey(): string | null {
    const editing = this.editing
    return editing === null ? null : editing.kind === 'new' ? 'new' : editing.slotId
  }

  /** People on the edited slot, who will not be told of the change. */
  private slotWarning(): string | undefined {
    const editing = this.editing
    const slot = editing?.kind === 'slot' ? this.activity?.slots.find(s => s.id === editing.slotId) : undefined
    const registrations = slot?.registrations ?? []
    const waitlisted = registrations.filter(r => r.waitlisted).length
    const registered = registrations.length - waitlisted
    if (registrations.length === 0) return undefined
    const who = [
      registered === 0 ? null : registered === 1 ? '1 inscrit·e' : `${registered} inscrit·es`,
      waitlisted === 0 ? null : `${waitlisted} en attente`,
    ].filter(part => part !== null).join(', ')
    return registrations.length === 1 ? `${who} ne sera pas prévenu·e.` : `${who} ne seront pas prévenu·es.`
  }

  /** The open form, built once per editing (typing, focus and an open picker survive broadcasts). */
  private form(submitLabel: 'Ajouter' | 'Enregistrer'): HTMLElement {
    if (this.openForm && this.openFormKey === this.editingKey) {
      this.openForm.setWarning(this.slotWarning())
      return this.openForm.root
    }
    const form = activitySlotForm({
      days: this.festivalDays,
      draft: this.draft,
      errors: this.slotErrors,
      submitLabel,
      warning: this.slotWarning(),
      onSubmit: () => void this.submitSlot(),
      onCancel: () => this.stopEditing(this.editing?.kind === 'slot' ? `slot-edit:${this.editing.slotId}` : 'slot-add'),
    })
    this.openForm = form
    this.openFormKey = this.editingKey
    return form.root
  }

  private slotRow(slot: SlotView): HTMLElement {
    if (this.editing?.kind === 'slot' && this.editing.slotId === slot.id) {
      return el('li', undefined, this.form('Enregistrer'))
    }
    const name = slotName(slot)
    const edit = el('button', 'ds-button ds-button--secondary', 'Modifier')
    edit.type = 'button'
    edit.dataset.key = `slot-edit:${slot.id}`
    edit.setAttribute('aria-label', `Modifier le créneau ${name}`)
    edit.addEventListener('click', () => this.startEditing({ kind: 'slot', slotId: slot.id }))
    const del = el('button', 'ds-button ds-button--ghost', 'Supprimer')
    del.type = 'button'
    del.dataset.key = `slot-del:${slot.id}`
    del.setAttribute('aria-label', `Supprimer le créneau ${name}`)
    del.addEventListener('click', () => {
      // The row may outlive broadcasts (unchanged list): the registrations are those of the latest view.
      const activity = this.activity
      if (!activity) return
      const current = activity.slots.find(s => s.id === slot.id) ?? slot
      const ids = registrationIds([current])
      this.deletions?.request({ kind: 'slot', activityId: current.activityId, id: current.id, registrationIds: ids },
        deletionMessage('Créneau supprimé', ids.length), `Créneau ${slotName(current)} (${activity.name}) non supprimé`)
    })
    // Short: beside two buttons, a phone would cut the full day; the buttons' names keep it.
    return el('li', undefined,
      el('div', 'ds-list__item ds-list__item--line',
        el('span', 'ds-list__title', `${shortDay(slot.day)} ${slot.startTime}–${slot.endTime}`),
        ...(slot.max === null ? [] : [el('span', 'ds-list__meta', `max ${slot.max}`)])),
      el('div', 'ds-list__actions', ...(this.noFestivalDays ? [] : [edit]), del))
  }

  // --- sync ---------------------------------------------------------------------------------

  private refresh(): void {
    if (!this.content || !this.currentView) return
    const activity = this.activity
    const gone = this.currentId !== null && !activity
    this.missing.hidden = !gone
    this.content.hidden = gone
    if (activity) {
      const sync = (f: Field<HTMLInputElement>, value: string) => {
        if (document.activeElement !== f.control) f.control.value = value
      }
      sync(this.name, activity.name)
      if ((activity.location ?? '') === this.pendingLocation) this.pendingLocation = null
      if (this.pendingLocation === null) sync(this.location, activity.location ?? '')
    }
    for (const part of this.existingOnly) part.hidden = activity === null
    this.renderSlots()
    // A vanished activity keeps its last known name: the dialog never loses its accessible name.
    if (activity) this.lastName = activity.name
    const heading = activity?.name ?? (this.currentId === null ? 'Nouvelle activité' : this.lastName)
    if (this.isConnected) this.dispatchEvent(new CustomEvent(HEADING_CHANGE, { detail: { heading }, bubbles: true }))
  }
}

if (!customElements.get('activity-drawer')) customElements.define('activity-drawer', ActivityDrawer)

declare global {
  interface HTMLElementTagNameMap {
    'activity-drawer': ActivityDrawer
  }
}
