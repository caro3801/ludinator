import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import type { CrewView, PostView, SlotView } from '../../../application/planning/CrewView'
import { conflictingVolunteerId } from '../../../domain/errors/ConflictError'
import { festivalDays } from '../../../domain/edition/editionDays'
import { el, field, refusalMessage, shellToast, type Field } from './dom'
import type { DeletionRequester } from './pendingDeletions'
import { slotForm, type SlotDraft, type SlotForm } from './slotForm'

/** Fired when the drawer heading changes: detail { heading }. */
export const HEADING_CHANGE = 'heading-change'

type Editing = { kind: 'new' } | { kind: 'slot'; slotId: string }

const slotLabel = (slot: SlotView): string => `${slot.window.day} ${slot.window.startTime}–${slot.window.endTime}`

/**
 * Edits one post (or creates it, `postId` null): name, minimum, location (each saved on blur),
 * slots (add, edit in place, delete), copy of another post's slots, deletion of the post.
 * Re-renders keep the open slot form and the focused control.
 */
export class PostDrawer extends HTMLElement {
  send: (action: string, payload: unknown) => Promise<unknown> = () => Promise.reject(new Error('not connected'))
  /** Injectable for tests; defaults to the shell's toaster. */
  toast: (options: ToastOptions) => void = shellToast
  deletions?: DeletionRequester

  private currentView: CrewView | null = null
  private currentId: string | null = null
  private adopting: { name: string; known: ReadonlySet<string> } | null = null
  private editing: Editing | null = null
  private draft: SlotDraft = { day: '', startTime: '', endTime: '' }
  private slotError: string | null = null
  private openForm: SlotForm | null = null
  private lastDay = ''

  private name!: Field<HTMLInputElement>
  private min!: Field<HTMLInputElement>
  private location!: Field<HTMLInputElement>
  private copy!: Field<HTMLSelectElement>
  private copyButton!: HTMLButtonElement
  private addButton!: HTMLButtonElement
  private deleteButton!: HTMLButtonElement
  private slotsEl!: HTMLElement
  private missing!: HTMLElement
  private content!: HTMLElement

  get postId(): string | null { return this.currentId }

  set postId(id: string | null) {
    this.currentId = id
    this.adopting = null
    this.editing = null
    this.slotError = null
    this.lastDay = ''
    this.build()
    this.refresh()
  }

  set view(view: CrewView) {
    this.currentView = view
    this.checkAdoption()
    this.refresh()
  }

  connectedCallback(): void {
    if (!this.content) this.build()
    this.refresh()
  }

  private get post(): PostView | null {
    return this.currentId === null ? null : this.currentView?.posts.find(p => p.id === this.currentId) ?? null
  }

  private build(): void {
    const text = (label: string, type: 'text' | 'number', hint?: string): Field<HTMLInputElement> => {
      const input = el('input')
      input.type = type
      if (type === 'number') { input.min = '1'; input.inputMode = 'numeric' }
      return field(label, input, hint)
    }
    this.name = text('Nom', 'text')
    this.min = text('Minimum', 'number')
    this.min.control.value = '1'
    this.location = text('Lieu', 'text', 'Ex. Grande tente, côté scène')
    this.location.control.addEventListener('blur', () => this.saveLocation())
    this.name.control.addEventListener('blur', () => this.saveName())
    this.min.control.addEventListener('blur', () => this.saveMin())

    this.slotsEl = el('div')
    this.addButton = el('button', 'ds-button ds-button--secondary', '+ Ajouter un créneau')
    this.addButton.type = 'button'
    this.addButton.dataset.key = 'slot-add'
    this.addButton.addEventListener('click', () => this.startEditing({ kind: 'new' }))

    this.copy = field('Copier les créneaux de…', el('select'))
    this.copyButton = el('button', 'ds-button ds-button--secondary', 'Copier')
    this.copyButton.type = 'button'
    this.copyButton.addEventListener('click', () => this.copySlots())

    this.deleteButton = el('button', 'ds-button ds-button--danger', 'Supprimer le poste')
    this.deleteButton.type = 'button'
    this.deleteButton.addEventListener('click', () => {
      if (this.currentId) this.deletions?.request({ kind: 'post', id: this.currentId }, 'Poste supprimé')
    })

    this.missing = el('p', undefined, "Ce poste n'existe plus.")
    this.content = el('div', undefined,
      this.name.root, this.min.root, this.location.root,
      el('h3', undefined, 'Créneaux'), this.slotsEl, this.addButton,
      this.copy.root, this.copyButton,
      this.deleteButton)
    this.replaceChildren(this.missing, this.content)
  }

  // --- fields -------------------------------------------------------------------------------

  private async run(target: Field, command: Promise<unknown>): Promise<boolean> {
    try {
      await command
      target.setError(null)
      return true
    } catch (err) {
      target.setError(refusalMessage(err))
      return false
    }
  }

  private saveName(): void {
    const name = this.name.control.value.trim()
    const post = this.post
    if (!post) {
      if (!name || this.adopting || this.currentId !== null) return
      this.create(name)
    } else if (name !== post.name) {
      if (!name) return this.name.setError('Le nom est obligatoire.')
      void this.run(this.name, this.send('UpdatePostName', { postId: post.id, name }))
    }
  }

  private create(name: string): void {
    const minVolunteers = Number.parseInt(this.min.control.value, 10)
    this.adopting = { name, known: new Set((this.currentView?.posts ?? []).map(p => p.id)) }
    void this.run(this.name, this.send('CreatePost', { name, minVolunteers: Number.isFinite(minVolunteers) ? minVolunteers : 1 }))
      .then(ok => { if (!ok) this.adopting = null; else this.checkAdoption(); this.refresh() })
  }

  /** The new post appears in a later view: take its id (a post that already had the name is not it). */
  private checkAdoption(): void {
    if (!this.adopting) return
    const { name, known } = this.adopting
    const created = this.currentView?.posts.find(p => p.name === name && !known.has(p.id))
    if (!created) return
    this.currentId = created.id
    this.adopting = null
  }

  private saveMin(): void {
    const post = this.post
    if (!post) return
    const value = Number.parseInt(this.min.control.value, 10)
    if (!Number.isFinite(value)) return this.min.setError('Indique un nombre entier.')
    if (value === post.minVolunteers) return this.min.setError(null)
    void this.run(this.min, this.send('UpdatePostMinVolunteers', { postId: post.id, minVolunteers: value }))
  }

  private saveLocation(): void {
    const post = this.post
    const location = this.location.control.value.trim()
    if (!post || location === post.location) return
    void this.run(this.location, this.send('UpdatePostLocation', { postId: post.id, location }))
  }

  // --- slots --------------------------------------------------------------------------------

  private get days() {
    return festivalDays(this.currentView?.editionDays ?? [], [])
  }

  private startEditing(editing: Editing): void {
    const slot = editing.kind === 'slot' ? this.post?.slots.find(s => s.id === editing.slotId) : undefined
    this.editing = editing
    this.slotError = null
    this.draft = slot
      ? { day: slot.window.day, startTime: slot.window.startTime, endTime: slot.window.endTime }
      : { day: this.lastDay, startTime: '', endTime: '' }
    this.renderSlots()
    this.slotsEl.querySelector<HTMLElement>('[data-key="slot-field:day"]')?.focus()
  }

  private stopEditing(focusKey: string): void {
    this.editing = null
    this.slotError = null
    this.renderSlots(focusKey)
  }

  private async submitSlot(): Promise<void> {
    const post = this.post
    const editing = this.editing
    if (!post || !editing) return
    const { day, startTime, endTime } = this.draft
    const command = editing.kind === 'new'
      ? this.send('AddSlotToPost', { postId: post.id, day, startTime, endTime })
      : this.send('UpdateSlotInPost', { postId: post.id, slotId: editing.slotId, day, startTime, endTime })
    try {
      await command
    } catch (err) {
      // Keep the form node: the permanent live region changes text in place, so it is announced.
      this.slotError = this.slotRefusal(err)
      this.openForm?.setError(this.slotError)
      this.openForm?.focusError()
      return
    }
    if (editing.kind === 'new') this.lastDay = day
    this.stopEditing(editing.kind === 'new' ? 'slot-add' : `slot-edit:${editing.slotId}`)
  }

  private slotRefusal(err: unknown): string | null {
    const message = refusalMessage(err)
    if (message === null) return null
    const volunteerId = conflictingVolunteerId(message)
    const name = this.currentView?.volunteers.find(v => v.id === volunteerId)?.name
    return name ? `${name} serait sur deux créneaux en même temps.` : message
  }

  private renderSlots(focusKey?: string): void {
    const active = document.activeElement
    const keep = focusKey ?? (active instanceof HTMLElement && this.slotsEl.contains(active) ? active.dataset.key : undefined)
    const post = this.post
    if (this.editing?.kind === 'slot' && !post?.slots.some(s => s.id === (this.editing as { slotId: string }).slotId)) {
      this.editing = null
    }
    const rows = (post?.slots ?? []).map(slot => this.slotRow(slot))
    const form = this.editing?.kind === 'new' ? el('li', undefined, this.form('Ajouter')) : null
    this.slotsEl.replaceChildren(el('ul', 'ds-list', ...(rows.length || form ? [...rows, ...(form ? [form] : [])] : [el('li', undefined, el('div', 'ds-list__item', 'Aucun créneau'))])))
    this.addButton.hidden = this.editing?.kind === 'new'
    if (keep) {
      const target = [...this.querySelectorAll<HTMLElement>('[data-key]')].find(e => e.dataset.key === keep)
      if (target && target !== document.activeElement) target.focus()
    }
  }

  private form(submitLabel: 'Ajouter' | 'Enregistrer'): HTMLElement {
    const form = slotForm({
      days: this.days,
      draft: this.draft,
      error: this.slotError,
      submitLabel,
      onSubmit: () => void this.submitSlot(),
      onCancel: () => this.stopEditing(this.editing?.kind === 'slot' ? `slot-edit:${this.editing.slotId}` : 'slot-add'),
    })
    this.openForm = form
    return form.root
  }

  private slotRow(slot: SlotView): HTMLElement {
    if (this.editing?.kind === 'slot' && this.editing.slotId === slot.id) {
      return el('li', undefined, this.form('Enregistrer'))
    }
    const label = slotLabel(slot)
    const edit = el('button', 'ds-button ds-button--secondary', 'Modifier')
    edit.type = 'button'
    edit.dataset.key = `slot-edit:${slot.id}`
    edit.setAttribute('aria-label', `Modifier le créneau ${label}`)
    edit.addEventListener('click', () => this.startEditing({ kind: 'slot', slotId: slot.id }))
    const del = el('button', 'ds-button ds-button--ghost', 'Supprimer')
    del.type = 'button'
    del.dataset.key = `slot-del:${slot.id}`
    del.setAttribute('aria-label', `Supprimer le créneau ${label}`)
    del.addEventListener('click', () =>
      this.deletions?.request({ kind: 'slot', postId: slot.postId, id: slot.id }, 'Créneau supprimé'))
    return el('li', undefined, el('div', 'ds-list__item', el('span', 'ds-list__title', label)), edit, del)
  }

  // --- copy ---------------------------------------------------------------------------------

  private copySlots(): void {
    const post = this.post
    const sourcePostId = this.copy.control.value
    if (!post) return
    if (!sourcePostId) return this.copy.setError('Choisis un poste.')
    void this.run(this.copy, this.send('CopySlotsToPost', { sourcePostId, targetPostId: post.id }))
  }

  private renderCopy(): void {
    const select = this.copy.control
    const previous = select.value
    const others = (this.currentView?.posts ?? []).filter(p => p.id !== this.currentId)
    const options = [el('option', undefined, 'Choisir un poste'), ...others.map(p => el('option', undefined, p.name))]
    options.forEach((option, i) => { option.value = i === 0 ? '' : others[i - 1]!.id })
    select.replaceChildren(...options)
    select.value = others.some(p => p.id === previous) ? previous : ''
  }

  // --- sync ---------------------------------------------------------------------------------

  private refresh(): void {
    if (!this.content || !this.currentView) return
    const post = this.post
    const gone = this.currentId !== null && !post
    this.missing.hidden = !gone
    this.content.hidden = gone
    if (post) {
      const sync = (f: Field<HTMLInputElement>, value: string) => {
        if (document.activeElement !== f.control) f.control.value = value
      }
      sync(this.name, post.name)
      sync(this.min, String(post.minVolunteers))
      sync(this.location, post.location)
    }
    const exists = post !== null
    this.location.control.disabled = !exists
    this.addButton.disabled = !exists
    this.copy.control.disabled = !exists
    this.copyButton.disabled = !exists
    this.deleteButton.hidden = !exists
    this.renderCopy()
    this.renderSlots()
    const heading = post?.name ?? (this.currentId === null ? 'Nouveau poste' : '')
    this.dispatchEvent(new CustomEvent(HEADING_CHANGE, { detail: { heading }, bubbles: true }))
  }
}

if (!customElements.get('post-drawer')) customElements.define('post-drawer', PostDrawer)

declare global {
  interface HTMLElementTagNameMap {
    'post-drawer': PostDrawer
  }
}
