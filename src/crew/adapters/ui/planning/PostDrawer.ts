import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import { AwaitedCreations, type Found } from '../../../application/planning/awaitedCreations'
import type { CrewView, PostView, SlotView } from '../../../application/planning/CrewView'
import { shortDayLabel } from '../../../application/planning/format'
import { conflictingVolunteerId } from '../../../domain/errors/ConflictError'
import { festivalDays } from '../../../../shared/edition/editionDays'
import { withReason } from '../../../../shared/text/withReason'
import { el, field, neighbourRow, section, shellToast, type Field } from '../../../../shared/ui/dom'
import { rawRefusal, refusalMessage } from './refusals'
import type { DeletionRequester } from './pendingDeletions'
import { slotForm, validateSlotDraft, type SlotDraft, type SlotErrors, type SlotForm } from './slotForm'

/** Fired when the drawer heading changes: detail { heading }. */
export const HEADING_CHANGE = 'heading-change'

/** Same bound as the Post aggregate. */
const MAX_LOCATION = 120

const MIN_REFUSED = "Le minimum doit être un nombre entier d'au moins 1."
const LOCATION_REFUSED = 'Le lieu ne doit pas dépasser 120 caractères.'

const CREATION_HINT = 'Le poste est créé dès que tu valides son nom. Tu pourras ensuite ajouter ses créneaux.'

type Editing = { kind: 'new' } | { kind: 'slot'; slotId: string }

/** What the fields hold, as typed. */
interface Typed { name: string; min: string; location: string }

const FIELD_NAMES = ['name', 'min', 'location'] as const
type FieldName = typeof FIELD_NAMES[number]

const FIELD_LABELS: Record<FieldName, string> = { name: 'Nom', min: 'Minimum', location: 'Lieu' }

const valueIn = (post: PostView, name: FieldName): string =>
  name === 'name' ? post.name : name === 'min' ? String(post.minVolunteers) : post.location

const notSaved = (name: FieldName, post: PostView): string => `${FIELD_LABELS[name]} de « ${post.name} » non enregistré`

/** A value sent and not answered yet. */
interface Sent {
  value: string
  /** The post held another value since the sending: only then does a state holding this one tell anything. */
  differed: boolean
  /** A state holds it: the field follows the post again, even if the answer never comes (it went to another tab). */
  received: boolean
}

/** A post being created. */
interface Creation {
  name: string
  minVolunteers: number
  /** What was typed when the panel was left; null while it is shown. */
  left: Typed | null
}

/** An integer ≥ 1, or null. */
function parseMin(raw: string): number | null {
  const value = Number(raw)
  return raw.trim() !== '' && Number.isInteger(value) && value >= 1 ? value : null
}

const slotLabel = (slot: SlotView): string => `${slot.window.day} ${slot.window.startTime}–${slot.window.endTime}`

/**
 * Edits one post (or creates it, `postId` null): name (saved on blur or Enter), minimum, location (saved on blur),
 * slots (add, edit in place, delete), copy of another post's slots, deletion of the post. These last
 * three only show once the post exists.
 * Re-renders keep the open slot form and the focused control.
 * Closed before a new post is there, it saves on that post what was typed since: it must get every state.
 */
export class PostDrawer extends HTMLElement {
  send: (action: string, payload: unknown) => Promise<unknown> = () => Promise.reject(new Error('not connected'))
  /** Injectable for tests; defaults to the shell's toaster. */
  toast: (options: ToastOptions) => void = shellToast
  deletions?: DeletionRequester

  private currentView: CrewView | null = null
  private currentId: string | null = null
  /** The creation this panel follows. */
  private creation: Creation | null = null
  /** Every creation whose post has not shown up yet. */
  private readonly awaited = new AwaitedCreations<Creation>(creation => this.loseCreation(creation))
  /** A validated name waits for a valid minimum to be sent. */
  private blockedByMin = false
  /**
   * Per post and field, the last value sent and not answered yet: it stands for the post's, or the old one would
   * come back and be sent again. Kept when the panel closes: offline, the answer may come much later.
   */
  private readonly sent = new Map<string, Sent>()
  /** Per post, refusals that came too late for their field, said together once every answer is there. */
  private readonly lateRefusals = new Map<string, string[]>()
  /** Fields whose error comes from a check made here: the value was not sent. */
  private readonly refusedHere = new Map<Field, string>()
  /** Fields typed in since they were last saved. */
  private readonly edited = new Set<Field>()
  /** The error under « Nom » is « Indique un nom. », not a refusal. */
  private asksName = false
  private isOnline = true
  /** Permanent live region: only its text changes. */
  private readonly waitingStatus = el('p')
  private editing: Editing | null = null
  private draft: SlotDraft = { day: '', startTime: '', endTime: '' }
  private slotErrors: SlotErrors = {}
  private openForm: SlotForm | null = null
  private lastDay = ''
  /** Slot ids in the order last rendered, to find a neighbour when a row disappears. */
  private renderedSlots: string[] = []

  private name!: Field<HTMLInputElement>
  private min!: Field<HTMLInputElement>
  private location!: Field<HTMLInputElement>
  private copy!: Field<HTMLSelectElement>
  private addButton!: HTMLButtonElement
  /** What needs an existing post: its slots, the copy and the deletion. */
  private existingOnly: HTMLElement[] = []
  private slotsEl!: HTMLElement
  private noDays!: HTMLElement
  private missing!: HTMLElement
  private content!: HTMLElement

  get postId(): string | null { return this.currentId }

  set postId(id: string | null) {
    this.leavePanel()
    this.creation = null
    this.currentId = id
    this.edited.clear()
    this.asksName = false
    this.editing = null
    this.slotErrors = {}
    this.lastDay = ''
    this.build()
    this.refresh()
  }

  /** To be set for every state, even while the panel is closed: a new post may be awaited. */
  set view(view: CrewView) {
    this.currentView = view
    this.markReceived(view)
    this.adopt(this.awaited.receive(view.posts))
    if (this.isConnected) this.refresh()
  }

  set online(online: boolean) {
    this.isOnline = online
    this.syncWaiting()
  }

  disconnectedCallback(): void {
    this.leavePanel()
  }

  connectedCallback(): void {
    if (this.creation) this.creation.left = null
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
    this.name = text('Nom', 'text', this.currentId === null ? CREATION_HINT : undefined)
    this.min = text('Minimum', 'number')
    this.min.control.value = '1'
    this.location = text('Lieu', 'text', 'Ex. Grande tente, côté scène')
    this.location.control.disabled = true
    this.location.control.addEventListener('blur', () => this.leaveField(this.location))
    this.name.control.addEventListener('blur', () => this.leaveField(this.name))
    this.name.control.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return
      e.preventDefault()
      this.enterName()
    })
    this.name.control.addEventListener('input', () => {
      if (!this.asksName || this.name.control.value.trim() === '') return
      this.asksName = false
      this.name.setError(null)
    })
    this.min.control.addEventListener('blur', () => this.leaveField(this.min))
    for (const f of [this.name, this.min, this.location]) f.control.addEventListener('input', () => this.edited.add(f))

    this.slotsEl = el('div')
    this.noDays = this.daysNotice()
    this.addButton = el('button', 'ds-button ds-button--secondary', '+ Ajouter un créneau')
    this.addButton.type = 'button'
    this.addButton.dataset.key = 'slot-add'
    this.addButton.addEventListener('click', () => this.startEditing({ kind: 'new' }))

    const copyButton = el('button', 'ds-button ds-button--secondary', 'Copier')
    copyButton.type = 'button'
    copyButton.addEventListener('click', () => this.copySlots())
    this.copy = field('Copier les créneaux de…', el('select'), undefined, copyButton)

    const deleteButton = el('button', 'ds-button ds-button--danger', 'Supprimer le poste')
    deleteButton.type = 'button'
    deleteButton.addEventListener('click', () => {
      const post = this.post
      if (post) this.deletions?.request({ kind: 'post', id: post.id }, 'Poste supprimé', `Poste « ${post.name} » non supprimé`)
    })

    this.missing = el('p', undefined, "Ce poste n'existe plus.")
    this.existingOnly = [
      section('post-slots', el('h3', undefined, 'Créneaux'), el('div', 'ds-stack', this.slotsEl, this.noDays, this.addButton)),
      section('post-copy', el('h3', undefined, 'Copier des créneaux'), this.copy.root),
      el('div', 'ds-actions', deleteButton),
    ]
    this.waitingStatus.setAttribute('role', 'status')
    this.content = el('div', 'ds-sections',
      el('div', 'ds-stack', this.name.root, this.min.root, el('div', 'ds-stack ds-stack--tight', this.location.root, this.waitingStatus)),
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
      target.setError(refusalMessage(err))
      return false
    }
  }

  private refuseHere(target: Field, message: string): void {
    this.refusedHere.set(target, message)
    target.setError(message)
  }

  /** The value is right, or already sent. */
  private accept(target: Field): void {
    this.refusedHere.delete(target)
    target.setError(null)
  }

  /**
   * Sends a value for the post; it stands for the post's until answered. The answer goes to the field if it still
   * shows this value; a refusal coming too late for that is said in a toast. Only the last value sent counts.
   */
  private async save(post: PostView, name: FieldName, value: string, action: string, payload: object): Promise<void> {
    const key = `${post.id}:${name}`
    // Null when saving what was left in a closed panel: the fields shown are another post's.
    const target = this.currentId === post.id ? this[name] : null
    const sent: Sent = { value, differed: valueIn(post, name) !== value, received: false }
    this.sent.set(key, sent)
    if (target) this.accept(target)
    let answer: unknown
    let refusal: { reason: string | null } | null = null
    try {
      answer = await this.send(action, { postId: post.id, ...payload })
    } catch (err) {
      refusal = { reason: refusalMessage(err) }
    }
    if (this.sent.get(key) !== sent) return
    this.sent.delete(key)
    const shown = target !== null && this.isConnected && this[name] === target
    if (shown && !this.refusedHere.has(target)) target.setError(refusal?.reason ?? null)
    // « forbidden » has no reason: the shell says it.
    if (refusal?.reason && !shown) {
      this.lateRefusals.set(post.id, [...this.lateRefusals.get(post.id) ?? [], withReason(notSaved(name, post), refusal.reason)])
    }
    this.tellLateRefusals(post.id)
    // No state follows these answers: the field would keep a value the post does not have.
    const stale = refusal ? !shown || refusal.reason === null : (answer as { duplicate?: boolean } | null)?.duplicate
    if (stale && this.isConnected) this.refresh()
  }

  private tellLateRefusals(postId: string): void {
    const messages = this.lateRefusals.get(postId)
    if (!messages || [...this.sent].some(([key, { received }]) => !received && key.startsWith(`${postId}:`))) return
    this.lateRefusals.delete(postId)
    this.tellAll(messages)
  }

  private markReceived(view: CrewView): void {
    for (const post of view.posts) {
      for (const name of FIELD_NAMES) {
        const sent = this.sent.get(`${post.id}:${name}`)
        if (!sent || sent.received) continue
        if (valueIn(post, name) !== sent.value) sent.differed = true
        else if (sent.differed) sent.received = true
      }
      this.tellLateRefusals(post.id)
    }
  }

  /** What a field shows for this post: the value not answered yet, else the received one. */
  private valueOf(target: Field, post: PostView): string {
    const name = target === this.name ? 'name' : target === this.min ? 'min' : 'location'
    const sent = this.sent.get(`${post.id}:${name}`)
    return sent && !sent.received ? sent.value : valueIn(post, name)
  }

  /** Untouched, a field of an existing post is not saved: its old value would undo a change received meanwhile. */
  private leaveField(target: Field): void {
    const post = this.post
    if (post && !this.edited.delete(target) && !target.control.hasAttribute('aria-invalid')) {
      target.control.value = this.valueOf(target, post)
    } else if (target === this.name) this.saveName()
    else if (target === this.min) this.saveMin()
    else this.saveLocation()
  }

  /** As leaving the field, which says nothing about a new post left without a name. */
  private enterName(): void {
    if (this.currentId === null && !this.creation && this.name.control.value.trim() === '') {
      this.asksName = true
      return this.name.setError('Indique un nom.')
    }
    this.leaveField(this.name)
  }

  private saveName(): void {
    const name = this.name.control.value.trim()
    const post = this.post
    if (!post) {
      if (!name || this.creation || this.currentId !== null) return
      this.create(name)
    } else if (name === this.valueOf(this.name, post)) {
      this.accept(this.name)
    } else if (!name) {
      this.refuseHere(this.name, 'Le nom est obligatoire.')
    } else {
      void this.save(post, 'name', name, 'UpdatePostName', { name })
    }
  }

  /** The minimum typed, or null (and the field flagged) when it is not an integer ≥ 1. */
  private readMin(): number | null {
    const value = parseMin(this.min.control.value)
    if (value === null) this.refuseHere(this.min, MIN_REFUSED)
    return value
  }

  private create(name: string): void {
    const minVolunteers = this.readMin()
    this.blockedByMin = minVolunteers === null
    if (minVolunteers === null) return
    this.accept(this.min)
    // Sent with the creation: left untouched from now on, they must not undo a change by someone else.
    this.edited.delete(this.name)
    this.edited.delete(this.min)
    const creation: Creation = { name, minVolunteers, left: null }
    this.creation = creation
    this.awaited.start(creation)
    this.location.control.disabled = false
    this.syncWaiting()
    this.send('CreatePost', { name, minVolunteers }).then(
      answer => this.agree(creation, answer),
      err => this.refuseCreation(creation, refusalMessage(err)))
  }

  /** Offline, the creation is queued, but what is typed after it lives in this page only. */
  private syncWaiting(): void {
    this.waitingStatus.textContent = this.creation && !this.isOnline
      ? `Hors ligne : le poste « ${this.creation.name} » sera créé au retour de la connexion. `
        + "Ce que tu changes d'ici là (nom, minimum, lieu) sera perdu si tu recharges ou quittes la page."
      : ''
  }

  private agree(creation: Creation, answer: unknown): void {
    if (!creation.left) this.name.setError(null)
    if (this.adopt(this.awaited.agree(creation, answer))) this.refresh()
  }

  private refuseCreation(creation: Creation, reason: string | null): void {
    this.awaited.drop(creation)
    if (this.creation === creation) this.creation = null
    this.syncWaiting()
    if (creation.left) this.tell(`Poste « ${creation.name} » non créé`, reason)
    else this.name.setError(reason)
  }

  /**
   * Already created, but it cannot be told from a namesake: nothing typed since can be saved. Shown, the panel
   * starts another post, or leaving « Nom » would create this one again.
   */
  private loseCreation(creation: Creation): void {
    const shown = this.creation === creation && !creation.left
    const { name, min, location } = creation.left ?? this.typed()
    const changed = name.trim() !== creation.name || min.trim() !== String(creation.minVolunteers) || location.trim() !== ''
    if (changed) {
      this.toast({
        message: `Poste « ${creation.name} » créé, mais ce que tu as changé ensuite (nom, minimum, lieu) n'est pas enregistré. Vérifie-le dans « Postes ».`,
        waitForAction: true,
      })
    } else if (shown) {
      this.toast({ message: `Poste « ${creation.name} » créé. Retrouve-le dans « Postes ».`, waitForAction: true })
    }
    if (this.creation === creation) this.creation = null
    if (!shown) return
    const focused = this.contains(document.activeElement)
    this.refusedHere.clear()
    this.postId = null
    if (focused) this.name.control.focus()
  }

  private typed(): Typed {
    return { name: this.name.control.value, min: this.min.control.value, location: this.location.control.value }
  }

  /** The panel is closed, or shows another post: its fields will not be seen again. */
  private leavePanel(): void {
    const post = this.post
    const refused = FIELD_NAMES.flatMap(name => {
      const reason = this.refusedHere.get(this[name])
      return reason ? [{ name, reason }] : []
    })
    this.refusedHere.clear()
    // Without a post yet, what was typed follows the creation.
    if (post) this.tellAll(refused.map(({ name, reason }) => withReason(notSaved(name, post), reason)))
    this.leaveCreation()
  }

  /** What was typed waits for the created post. */
  private leaveCreation(): void {
    if (this.blockedByMin) this.leaveBlocked()
    if (!this.creation) return
    this.creation.left ??= this.typed()
  }

  /** A validated name not sent yet: the post is created if its minimum was corrected, else its loss is said. */
  private leaveBlocked(): void {
    this.blockedByMin = false
    const name = this.name.control.value.trim()
    if (!name) return
    if (parseMin(this.min.control.value) === null) this.tell(`Poste « ${name} » non créé`, MIN_REFUSED)
    else this.saveName()
  }

  /**
   * Created posts showed up: saves what was typed since. True when one is the post shown: it takes its id,
   * and a field still focused is saved on blur.
   */
  private adopt(found: Found<Creation>[]): boolean {
    let shown = false
    for (const { creation, id } of found) {
      const post = this.currentView?.posts.find(p => p.id === id)
      if (!post) continue
      if (creation.left) {
        this.saveLeft(post, creation, creation.left)
        continue
      }
      this.currentId = post.id
      this.creation = null
      for (const f of [this.name, this.min, this.location]) if (document.activeElement !== f.control) this.leaveField(f)
      shown = true
    }
    return shown
  }

  /**
   * What was changed since the creation, and that only: the post may already hold a change by someone else.
   * Same checks as the fields; they are gone, so a refusal is said in a toast.
   */
  private saveLeft(post: PostView, created: Creation, typed: Typed): void {
    const invalid: string[] = []
    const name = typed.name.trim()
    const minVolunteers = parseMin(typed.min)
    const location = typed.location.trim()
    if (name && name !== created.name && name !== post.name) void this.save(post, 'name', name, 'UpdatePostName', { name })
    if (minVolunteers === null) invalid.push(withReason(notSaved('min', post), MIN_REFUSED))
    else if (minVolunteers !== created.minVolunteers && minVolunteers !== post.minVolunteers) void this.save(post, 'min', String(minVolunteers), 'UpdatePostMinVolunteers', { minVolunteers })
    if (location.length > MAX_LOCATION) invalid.push(withReason(notSaved('location', post), LOCATION_REFUSED))
    else if (location && location !== post.location) void this.save(post, 'location', location, 'UpdatePostLocation', { location })
    this.tellAll(invalid)
  }

  /** In one toast: a second one would replace the first before it can be read. */
  private tellAll(messages: string[]): void {
    if (messages.length > 0) this.toast({ message: messages.join(' '), waitForAction: true })
  }

  /** `reason` is null for « forbidden », which the shell announces. */
  private tell(outcome: string, reason: string | null): void {
    if (reason !== null) this.toast({ message: withReason(outcome, reason), waitForAction: true })
  }

  private saveMin(): void {
    const post = this.post
    const value = this.readMin()
    if (value === null) return
    if (!post || String(value) === this.valueOf(this.min, post)) {
      this.accept(this.min)
      if (this.blockedByMin) this.saveName()
      return
    }
    void this.save(post, 'min', String(value), 'UpdatePostMinVolunteers', { minVolunteers: value })
  }

  private saveLocation(): void {
    const post = this.post
    const location = this.location.control.value.trim()
    if (location.length > MAX_LOCATION) return this.refuseHere(this.location, LOCATION_REFUSED)
    if (!post || location === this.valueOf(this.location, post)) return this.accept(this.location)
    void this.save(post, 'location', location, 'UpdatePostLocation', { location })
  }

  // --- slots --------------------------------------------------------------------------------

  private get days() {
    return festivalDays(this.currentView?.editionDays ?? [], [])
  }

  /** Slots only sit on festival days: without any, the slot form gives way to this notice. */
  private get noFestivalDays(): boolean {
    return (this.currentView?.editionDays ?? []).length === 0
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
    const slot = editing.kind === 'slot' ? this.post?.slots.find(s => s.id === editing.slotId) : undefined
    this.editing = editing
    this.slotErrors = {}
    this.draft = slot
      ? { day: slot.window.day, startTime: slot.window.startTime, endTime: slot.window.endTime }
      : { day: this.lastDay, startTime: '', endTime: '' }
    this.renderSlots()
    this.slotsEl.querySelector<HTMLElement>('[data-key="slot-field:day"]')?.focus()
  }

  private stopEditing(focusKey: string): void {
    this.editing = null
    this.slotErrors = {}
    this.renderSlots(focusKey)
  }

  private async submitSlot(): Promise<void> {
    const post = this.post
    const editing = this.editing
    if (!post || !editing) return
    const day = this.draft.day.trim()
    const { startTime, endTime } = this.draft
    const invalid = validateSlotDraft({ day, startTime, endTime })
    if (Object.keys(invalid).length > 0) return this.showSlotErrors(invalid)
    const command = editing.kind === 'new'
      ? this.send('AddSlotToPost', { postId: post.id, day, startTime, endTime })
      : this.send('UpdateSlotInPost', { postId: post.id, slotId: editing.slotId, day, startTime, endTime })
    try {
      await command
    } catch (err) {
      const message = this.slotRefusal(err)
      return this.showSlotErrors(message === null ? {} : { day: message })
    }
    if (editing.kind === 'new') this.lastDay = day
    this.stopEditing(editing.kind === 'new' ? 'slot-add' : `slot-edit:${editing.slotId}`)
  }

  /** Keeps the form node: the permanent live regions change text in place, so they are announced. */
  private showSlotErrors(errors: SlotErrors): void {
    this.slotErrors = errors
    this.openForm?.setErrors(errors)
    this.openForm?.focusError()
  }

  private slotRefusal(err: unknown): string | null {
    const volunteerId = conflictingVolunteerId(rawRefusal(err))
    const name = this.currentView?.volunteers.find(v => v.id === volunteerId)?.name
    return name ? `${name} serait sur deux créneaux en même temps.` : refusalMessage(err)
  }

  private renderSlots(focusKey?: string): void {
    const active = document.activeElement
    const keep = focusKey ?? (active instanceof HTMLElement && this.slotsEl.contains(active) ? active.dataset.key : undefined)
    const post = this.post
    if (this.editing?.kind === 'slot' && !post?.slots.some(s => s.id === (this.editing as { slotId: string }).slotId)) {
      this.editing = null
    }
    if (this.noFestivalDays) this.editing = null
    const rows = (post?.slots ?? []).map(slot => this.slotRow(slot))
    const form = this.editing?.kind === 'new' ? el('li', undefined, this.form('Ajouter')) : null
    this.slotsEl.replaceChildren(el('ul', 'ds-list', ...(rows.length || form ? [...rows, ...(form ? [form] : [])] : [el('li', undefined, el('div', 'ds-list__item', 'Aucun créneau'))])))
    this.noDays.hidden = !this.noFestivalDays
    this.addButton.hidden = this.editing?.kind === 'new' || this.noFestivalDays
    const before = this.renderedSlots
    this.renderedSlots = (post?.slots ?? []).map(s => s.id)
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

  private form(submitLabel: 'Ajouter' | 'Enregistrer'): HTMLElement {
    const form = slotForm({
      days: this.days,
      draft: this.draft,
      errors: this.slotErrors,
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
    del.addEventListener('click', () => {
      const post = this.post
      if (post) this.deletions?.request({ kind: 'slot', postId: post.id, id: slot.id }, 'Créneau supprimé', `Créneau ${label} (${post.name}) non supprimé`)
    })
    // Short, as in « Postes »: beside two buttons, a phone would cut the full day; the buttons' names keep it.
    const text = `${shortDayLabel(slot.window.day)} ${slot.window.startTime}–${slot.window.endTime}`
    return el('li', undefined,
      el('div', 'ds-list__item ds-list__item--line', el('span', 'ds-list__title', text)),
      el('div', 'ds-list__actions', ...(this.noFestivalDays ? [] : [edit]), del))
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
      for (const f of [this.name, this.min, this.location]) {
        // A refused value stays, with its error.
        if (document.activeElement === f.control || f.control.hasAttribute('aria-invalid')) continue
        f.control.value = this.valueOf(f, post)
      }
    }
    const exists = post !== null
    if (exists) this.name.removeHint()
    if (exists) this.location.control.disabled = false
    for (const part of this.existingOnly) part.hidden = !exists
    this.syncWaiting()
    this.renderCopy()
    this.renderSlots()
    const heading = post?.name ?? (this.currentId === null ? 'Nouveau poste' : '')
    if (this.isConnected) this.dispatchEvent(new CustomEvent(HEADING_CHANGE, { detail: { heading }, bubbles: true }))
  }
}

if (!customElements.get('post-drawer')) customElements.define('post-drawer', PostDrawer)

declare global {
  interface HTMLElementTagNameMap {
    'post-drawer': PostDrawer
  }
}
