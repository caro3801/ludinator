import '../../../../design-system/components/DsIcon'
import '../../../../design-system/components/DsStatus'
import { el, icon, section } from '../../../../shared/ui/dom'
import { noResult } from '../../../../shared/ui/noResult'
import { guardedButton } from '../../../../shared/ui/guardedButton'
import { normalizeName } from '../../../../shared/text/normalizeName'
import type { FestView, SlotView } from '../../../application/programme/FestView'
import {
  programmeView, searchAnnouncement, slotlessActivities,
  type DayGroup, type PendingChange, type PersonRow, type ProgrammeFilters, type ProgrammeSlot, type SlotlessActivity,
} from '../../../application/programme/programmeView'
import type { PendingRegistration } from './pendingRegistrations'
import { nameForm, type NameForm } from './RegisterInline'

export interface SlotRef {
  activityId: string
  slotId: string
}

/** What the programme asks its owner to do (the owner sends the commands and says what happened). */
export interface ProgrammeActions {
  /** Returns what to announce once the name is taken (« Léa ajouté·e »), if anything. */
  register(slot: SlotRef, personName: string): string | void
  cancel(slot: SlotRef, registrationId: string): void
  correct(slot: SlotRef, registrationId: string, personName: string): void
}

/** Detail of `open-activity`: null for a new one; `key` is the `data-key` of what opened it, for the focus. */
export interface OpenActivity {
  activityId: string | null
  key: string
}

export interface ProgrammeState {
  view: FestView
  editionDays: readonly string[]
  filters: ProgrammeFilters
  /** Registrations of this device not in the state yet: shown « à envoyer ». */
  pending: readonly PendingRegistration[]
  /** Cancellations and corrections of this device not sent yet: their row is marked, its buttons inactive. */
  changes?: readonly PendingChange[]
  now: Date
  /** For an admin, each slot opens its activity (event `open-activity`), and the activities without slot are listed last. */
  admin?: boolean
}

type Editing =
  | { kind: 'register'; slot: SlotRef; form: NameForm }
  | { kind: 'correct'; slot: SlotRef; registrationId: string; form: NameForm }

const NO_ACTIONS: ProgrammeActions = { register: () => {}, cancel: () => {}, correct: () => {} }

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
const plural = (n: number, one: string, many: string): string => `${n} ${n < 2 ? one : many}`

function button(label: string, variant: string, key: string, run: () => void, ariaLabel?: string, available = true): HTMLButtonElement {
  const b = guardedButton(label, variant, available, run)
  b.dataset.key = key
  if (ariaLabel) b.setAttribute('aria-label', ariaLabel)
  return b
}

const TO_SEND: Record<PendingChange['kind'], string> = { cancel: 'désinscription à envoyer', update: 'à envoyer' }

function status(text: string, tone: string | null): HTMLElement {
  const s = el('ds-status', undefined, el('span', undefined, text))
  if (tone) s.setAttribute('tone', tone)
  return s
}

/** A valid, unique HTML id per day: every other character, `_` included, becomes `_<hex>_`. */
const dayTitleId = (day: string): string =>
  `fest-day-${day.replace(/[^\p{L}\p{N}-]/gu, c => `_${c.codePointAt(0)!.toString(16)}_`)}`

/**
 * The Programme: one subsection per festival day, its slots each with its fill, « Inscrire » (inline « Nom » field
 * opened under the slot) and its people in a disclosure (state, « Corriger », « Désinscrire »). For an admin,
 * a last subsection « Sans créneau » lists the activities that no day shows.
 * A search without result offers to clear it (event `clear-filters`, handled by the screen).
 * Rebuilt on every state; the focus goes back to the element with the same `data-key` (for a row that opens
 * an activity and is gone: to another row of that activity), and the open
 * field is the same node, so typing survives a broadcast.
 */
export class ProgrammeView extends HTMLElement {
  actions: ProgrammeActions = NO_ACTIONS

  private state: ProgrammeState | null = null
  private editing: Editing | null = null
  /** Disclosures the person opened (kept across renders). */
  private readonly openSlots = new Set<string>()
  /** Where the focus goes when the element of a key disappeared (e.g. the person just removed): kept until used. */
  private readonly fallbacks = new Map<string, string[]>()
  private slotsById = new Map<string, SlotView>()

  setState(state: ProgrammeState): void {
    this.state = state
    this.render()
  }

  connectedCallback(): void {
    this.classList.add('ds-sections', 'ds-sections--nested')
    this.render()
  }

  /** The current element carrying this `data-key` (`register:<slotId>`, `cancel:<regId>`…). */
  byKey(key: string): HTMLElement | null {
    return [...this.querySelectorAll<HTMLElement>('[data-key]')].find(e => e.dataset.key === key) ?? null
  }

  /** The first row that opens this activity (admins only). */
  byActivity(activityId: string): HTMLElement | null {
    return [...this.querySelectorAll<HTMLElement>('[data-activity-id]')].find(e => e.dataset.activityId === activityId) ?? null
  }

  private render(): void {
    if (!this.isConnected || !this.state) return
    const { view, editionDays, filters, now, pending, changes = [], admin } = this.state
    this.slotsById = new Map(view.activities.flatMap(a => a.slots.map(s => [s.id, s] as const)))
    const groups = programmeView(view, editionDays, filters, now, pending, changes)
    const slotless = admin ? slotlessActivities(view, filters) : []
    this.dropStaleEditing()

    const active = document.activeElement
    const hadFocus = active instanceof HTMLElement && this.contains(active)
    const inForm = hadFocus && this.editing?.form.root.contains(active) ? active : null
    const key = hadFocus ? active.dataset.key : undefined
    const activityId = hadFocus ? active.dataset.activityId : undefined

    this.replaceChildren(...this.content(groups, slotless))

    if (!hadFocus) return
    if (inForm) { inForm.focus(); return }
    if (!key) return
    const same = this.byKey(key)
    if (same) { same.focus(); return }
    const fallback = (this.fallbacks.get(key) ?? []).map(k => this.byKey(k)).find(e => e !== null)
    this.fallbacks.delete(key)
    if (fallback) { fallback.focus(); return }
    // A row that opens an activity changes key when the activity gets its first slot or loses its last one.
    if (activityId !== undefined) this.byActivity(activityId)?.focus()
  }

  private content(groups: DayGroup[], slotless: SlotlessActivity[]): Node[] {
    const { view, filters } = this.state!
    if (view.activities.length === 0) return [el('p', undefined, "Aucune activité pour l'instant.")]
    if (groups.length === 0 && slotless.length === 0) {
      return [filters.search.trim() !== ''
        ? noResult(searchAnnouncement(0, 0), 'Effacer la recherche')
        : el('p', undefined, 'Aucun créneau pour l\'instant.')]
    }
    const days = groups.map(group => section(dayTitleId(group.day), el('h3', undefined, capitalize(group.label)),
      group.slots.length === 0
        ? el('p', undefined, 'Aucun créneau.')
        : el('ul', 'ds-list', ...group.slots.flatMap(slot => this.slotItems(group.day, slot)))))
    if (slotless.length === 0) return days
    return [...days, section('fest-slotless', el('h3', undefined, 'Sans créneau'),
      el('ul', 'ds-list', ...slotless.map(activity => this.slotlessItem(activity))))]
  }

  private dropStaleEditing(): void {
    const editing = this.editing
    if (!editing) return
    const slot = this.slotsById.get(editing.slot.slotId)
    if (!slot || (editing.kind === 'correct' && !slot.registrations.some(r => r.id === editing.registrationId))) this.editing = null
  }

  private slotItems(day: string, slot: ProgrammeSlot): HTMLElement[] {
    const ref: SlotRef = { activityId: slot.activityId, slotId: slot.slotId }
    const hours = `${slot.startTime}–${slot.endTime}`
    const title = `${hours} · ${slot.activityName}`
    const item = this.state!.admin ? this.openingItem(slot.activityId, slot.activityName, `activity-slot:${slot.slotId}`) : el('div', 'ds-list__item')
    item.append(el('span', 'ds-list__title', title))
    if (slot.location) item.append(el('span', 'ds-list__meta', slot.location))
    if (slot.past) {
      item.classList.add('ds-list__item--past')
      item.append(el('span', 'ds-list__meta', 'Terminé')) // never told by colour alone
      if (!this.state!.admin) { // on a button, a label would hide what the row shows
        item.setAttribute('role', 'group')
        item.setAttribute('aria-label', `${title} (passé)`)
      }
    }
    item.append(el('span', 'ds-list__statuses', status(slot.fill, slot.full ? 'warning' : null),
      ...(slot.warning ? [status(slot.warning, 'warning')] : [])))
    const register = button('Inscrire', 'secondary', `register:${slot.slotId}`, () => this.openRegister(ref),
      `Inscrire sur ${slot.activityName} ${day} ${hours}`)
    const row = el('li', undefined, item, register)
    row.dataset.slotId = slot.slotId
    const items = [row]
    if (this.editing?.kind === 'register' && this.editing.slot.slotId === slot.slotId) {
      items.push(el('li', undefined, el('div', 'ds-list__item', this.editing.form.root)))
    }
    const people = this.people(ref, slot)
    if (people) items.push(el('li', undefined, el('div', 'ds-list__item', people)))
    return items
  }

  /** The row an admin touches to open the activity: its name is « Modifier <activité>, » then all the row shows. */
  private openingItem(activityId: string, name: string, key: string): HTMLButtonElement {
    const item = el('button', 'ds-list__item ds-list__item--open', el('span', 'ds-visually-hidden', `Modifier ${name}, `))
    item.type = 'button'
    item.dataset.key = key
    item.dataset.activityId = activityId
    item.addEventListener('click', () => this.dispatchEvent(
      new CustomEvent<OpenActivity>('open-activity', { detail: { activityId, key }, bubbles: true })))
    return item
  }

  private slotlessItem(activity: SlotlessActivity): HTMLElement {
    const item = this.openingItem(activity.activityId, activity.name, `activity:${activity.activityId}`)
    item.append(el('span', 'ds-list__title', activity.name))
    if (activity.location) item.append(el('span', 'ds-list__meta', activity.location))
    item.append(el('span', 'ds-list__meta', 'Aucun créneau'))
    return el('li', undefined, item)
  }

  private people(ref: SlotRef, slot: ProgrammeSlot): HTMLElement | null {
    const pending = slot.pending
    if (slot.people.length === 0 && pending.length === 0) return null
    const raw = this.slotsById.get(slot.slotId)
    const registered = raw?.registeredCount ?? 0
    const waiting = raw?.waitlistCount ?? 0
    // Counted on the whole slot, whatever the search shows.
    const changed = new Set((this.state!.changes ?? []).map(c => c.registrationId))
    const toSend = this.state!.pending.filter(p => p.slotId === slot.slotId).length
      + (raw?.registrations ?? []).filter(r => changed.has(r.id)).length
    const summaryText = [
      plural(registered, 'inscrit·e', 'inscrit·es'),
      ...(waiting > 0 ? [`${waiting} en attente`] : []),
      ...(toSend > 0 ? [`${toSend} à envoyer`] : []),
    ].join(' · ')
    const summary = el('summary', 'ds-disclosure__summary', icon('chevron-down'), el('span', undefined, summaryText))
    summary.dataset.key = `people:${slot.slotId}`
    const rows = [
      ...slot.people.map(person => this.personItem(ref, person)),
      ...pending.map(p => el('li', undefined,
        el('div', 'ds-list__item', el('span', 'ds-list__title', p.name), el('span', 'ds-list__meta', 'à envoyer')))),
    ]
    const details = el('details', 'ds-disclosure', summary, el('ul', 'ds-list', ...rows))
    details.dataset.slotId = slot.slotId
    const open = this.state!.filters.search.trim() !== '' || this.openSlots.has(slot.slotId)
    details.open = open
    // Compared with the last known state, not the rendered one: only a change the person makes is recorded.
    let last = open
    details.addEventListener('toggle', () => {
      if (details.open === last) return
      last = details.open
      if (details.open) this.openSlots.add(slot.slotId)
      else this.openSlots.delete(slot.slotId)
    })
    return details
  }

  private personItem(ref: SlotRef, person: PersonRow): HTMLElement {
    const editing = this.editing
    if (editing?.kind === 'correct' && editing.registrationId === person.registrationId) {
      return el('li', undefined, el('div', 'ds-list__item', editing.form.root))
    }
    const id = person.registrationId
    const available = !person.toSend
    return el('li', undefined,
      el('div', 'ds-list__item', el('span', 'ds-list__title', person.name), el('span', 'ds-list__meta', person.state),
        ...(person.toSend ? [el('span', 'ds-list__meta', TO_SEND[person.toSend])] : [])),
      el('div', 'ds-list__actions',
        button('Corriger', 'ghost', `correct:${id}`, () => this.openCorrect(ref, id), `Corriger ${person.name}`, available),
        button('Désinscrire', 'ghost', `cancel:${id}`, () => {
          // The row stays while the cancellation is not sent (offline): the focus leaves it only when it goes.
          const away = [`people:${ref.slotId}`, `register:${ref.slotId}`]
          this.fallbacks.set(`cancel:${id}`, away)
          this.fallbacks.set(`correct:${id}`, away)
          this.actions.cancel(ref, id)
        }, `Désinscrire ${person.name}`, available)))
  }

  /**
   * The name shown on the slot (registered, waiting or not sent yet; a correction not sent yet by its new
   * name) that matches `name`, or null.
   */
  private homonym(slotId: string, name: string): string | null {
    const wanted = normalizeName(name)
    const corrected = new Map<string, string>()
    for (const c of this.state?.changes ?? []) if (c.kind === 'update') corrected.set(c.registrationId, c.personName)
    const names = [
      ...(this.slotsById.get(slotId)?.registrations ?? []).map(r => corrected.get(r.id) ?? r.personName),
      ...(this.state?.pending ?? []).filter(p => p.slotId === slotId).map(p => p.personName),
    ]
    return names.find((n): n is string => n !== null && normalizeName(n) === wanted) ?? null
  }

  private openRegister(slot: SlotRef): void {
    const form = nameForm({
      submitLabel: 'Valider',
      closeLabel: 'Fermer',
      keepOpen: true,
      duplicateOf: name => this.homonym(slot.slotId, name),
      onSubmit: name => {
        this.openSlots.add(slot.slotId) // the person shows up in the list right under the field
        return this.actions.register(slot, name)
      },
      onClose: () => this.closeEditing(`register:${slot.slotId}`),
    })
    this.editing = { kind: 'register', slot, form }
    this.render()
    form.focus()
  }

  private openCorrect(slot: SlotRef, registrationId: string): void {
    const initial = this.slotsById.get(slot.slotId)?.registrations.find(r => r.id === registrationId)?.personName ?? ''
    const back = `correct:${registrationId}`
    const form = nameForm({
      submitLabel: 'Enregistrer',
      closeLabel: 'Annuler',
      initial,
      keepOpen: false,
      onSubmit: name => {
        if (name !== initial) this.actions.correct(slot, registrationId, name)
        this.closeEditing(back)
      },
      onClose: () => this.closeEditing(back),
    })
    this.editing = { kind: 'correct', slot, registrationId, form }
    this.render()
    form.focus()
  }

  private closeEditing(focusKey: string): void {
    this.editing = null
    this.render()
    this.byKey(focusKey)?.focus()
  }
}

if (!customElements.get('fest-programme')) customElements.define('fest-programme', ProgrammeView)

declare global {
  interface HTMLElementTagNameMap {
    'fest-programme': ProgrammeView
  }
}
