import type { ToastOptions } from '../../../design-system/components/DsToaster'
import '../../../design-system/components/DsSegmented'
import '../../../design-system/components/DsDrawer'
import type { DsDrawer } from '../../../design-system/components/DsDrawer'
import { PendingDeletions } from '../../../shared/ui/pendingDeletions'
import { el, shellToast } from '../../../shared/ui/dom'
import { CLEAR_FILTERS } from '../../../shared/ui/noResult'
import { generateId } from '../../../shared/generateId'
import type { FestView } from '../../application/programme/FestView'
import { changeRefusalMessage, festRefusalMessage, registrationRefusalMessage } from '../../application/programme/festRefusals'
import { withoutPendingFest } from '../../application/programme/withoutPending'
import { ERASED_NAME, programmeView, searchAnnouncement, slotlessActivities, type ProgrammeFilters } from '../../application/programme/programmeView'
import { parseFestSection, type FestSection } from '../../domain/festSection'
import type { FestViewStore } from '../../ports/FestViewStore'
import { LocalStorageFestViewStore } from '../storage/LocalStorageFestViewStore'
import './programme/ProgrammeFiltersBar'
import './programme/ProgrammeView'
import './programme/ActivityDrawer'
import './entries/EntryCounter'
import type { EntryCounter } from './entries/EntryCounter'
import './attendance/AttendanceView'
import type { AttendanceView } from './attendance/AttendanceView'
import { HEADING_CHANGE, type ActivityDeletion, type ActivityDrawer } from './programme/ActivityDrawer'
import { FILTERS_CHANGE, type ProgrammeFiltersBar } from './programme/ProgrammeFiltersBar'
import type { OpenActivity, ProgrammeView, SlotRef } from './programme/ProgrammeView'
import { PendingRegistrations, waitlistMessage, type PendingRegistration, type QueuedCommand } from './programme/pendingRegistrations'
import { PendingChanges, asChange, type PendingChange } from './programme/pendingChanges'

export interface FestScreenUser {
  id: string
  name: string
  role: 'admin' | 'staff'
}

const SECTION_LABELS: Record<FestSection, string> = { programme: 'Programme', entries: 'Entrées', attendance: 'Fréquentation' }
const NEW_ACTIVITY = 'new-activity'
const EMPTY_VIEW: FestView = { activities: [], entries: [] }

const pad = (n: number): string => String(n).padStart(2, '0')
/** Local date AAAA-MM-JJ (not the UTC one: after midnight it is already the next day). */
const localIsoDate = (at: Date): string => `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`

/** A refused command as the connection reports it (only the payload and the error are read). */
export interface FestRejection {
  error: string
  payload?: unknown
}

/**
 * Fest screen: the « Fest » sections (Programme / Entrées / Fréquentation), the last one chosen being
 * remembered per device. The Programme pane is a section (« + Nouvelle activité » in its header, for an admin)
 * that holds the day chips, the search and the programme (register,
 * cancel, correct, « à envoyer » rows of the offline queue — registrations, cancellations, corrections —, waitlist toasts); the « Entrées » pane holds
 * the shared entry counter (its `pendingCommands` set by the page wiring); the « Fréquentation » pane holds
 * the attendance per hour (chart, table, CSV), today being the local date of `now`.
 * Until the first state, a status stands for the Programme and the « Fréquentation »; the counter stays usable.
 * A message that arrives late (waitlist, refusal) waits while an « Annuler » is open: replacing it would send its deletion.
 */
export class FestScreen extends HTMLElement {
  readonly programmePane: HTMLElement = el('section', 'ds-section')
  readonly entriesPane: HTMLElement = el('div')
  readonly attendancePane: HTMLElement = el('div')
  /** The entry counter of the « Entrées » pane: sends and toasts through this screen. */
  readonly entryCounter: EntryCounter = el('entry-counter')
  /** The attendance view of the « Fréquentation » pane: fed with the view and the festival days of this screen. */
  readonly attendance: AttendanceView = el('attendance-view')

  private currentView: FestView = EMPTY_VIEW
  /** Whether a state was received: before, the empty view says nothing true. */
  private hasState = false
  private isConnectionLost = false
  /** « Chargement… », or offline, before the first state (WCAG 4.1.3). */
  private readonly loadingStatus = el('p')
  private days: readonly string[] = []
  private currentUser: FestScreenUser | null = null
  private readonly pending = new PendingRegistrations()
  private readonly changes = new PendingChanges()
  private filters: ProgrammeFilters = { days: new Set(), search: '' }
  private readonly filtersBar = el('programme-filters-bar') as ProgrammeFiltersBar
  private readonly programme = el('fest-programme') as ProgrammeView
  private readonly newActivity = el('button', 'ds-button ds-button--secondary', '+ Nouvelle activité')
  /** Announces what a search found (WCAG 4.1.3). */
  private readonly searchStatus = el('p', 'ds-visually-hidden')
  /** Announces a correction made offline: « Marius à envoyer » (WCAG 4.1.3); a cancellation has its toast. */
  private readonly actionStatus = el('p', 'ds-visually-hidden')
  private announceTimer?: ReturnType<typeof setTimeout>
  private store: FestViewStore | null = null
  private section: FestSection | null = null
  private segmentedControl?: HTMLElement
  private drawer: DsDrawer | null = null
  private activityDrawer: ActivityDrawer | null = null
  /** What opened the drawer: gets the focus back when it closes. */
  private opened: OpenActivity = { activityId: null, key: NEW_ACTIVITY }
  private readonly deletions = new PendingDeletions<ActivityDeletion>({
    send: (action, payload) => this.send(action, payload),
    toast: o => this.toast(o),
    changed: () => this.update(),
    command: item => item.kind === 'activity'
      ? { action: 'DeleteActivity', payload: { activityId: item.id, registrationIds: item.registrationIds } }
      : { action: 'RemoveSlotFromActivity', payload: { activityId: item.activityId, slotId: item.id, registrationIds: item.registrationIds } },
    refusal: festRefusalMessage,
  })

  send: (action: string, payload: unknown) => Promise<unknown> = () => Promise.reject(new Error('not connected'))
  /** Injectable for tests; defaults to the shell's toaster. */
  toast: (options: ToastOptions) => void = shellToast
  /** Whether the connection is up: a name taken offline is announced « à envoyer ». */
  online = true
  /** Injectable for tests: past slots are those ended before now. */
  now: () => Date = () => new Date()

  constructor() {
    super()
    this.filtersBar.addEventListener(FILTERS_CHANGE, e => {
      this.filters = (e as CustomEvent<ProgrammeFilters>).detail
      this.update()
    })
    this.programme.actions = {
      register: (slot, personName) => this.register(slot, personName),
      cancel: (slot, registrationId) => this.cancel(slot, registrationId),
      correct: (slot, registrationId, personName) => this.correct(slot, registrationId, personName),
    }
    // From « + Nouvelle activité » (header) and each row of the programme that opens an activity.
    this.programmePane.addEventListener('open-activity', e => this.openActivity((e as CustomEvent<OpenActivity>).detail))
    this.programmePane.addEventListener(CLEAR_FILTERS, () => this.clearSearch())
    this.loadingStatus.setAttribute('role', 'status')
    this.searchStatus.setAttribute('role', 'status')
    this.actionStatus.setAttribute('role', 'status')
    this.buildProgrammePane()
    this.entryCounter.send = (action, payload) => this.send(action, payload)
    this.entryCounter.toast = o => this.toast(o)
    this.entriesPane.append(this.entryCounter)
    this.attendance.today = () => localIsoDate(this.now())
    this.attendancePane.append(this.attendance)
    this.entryCounter.loading = true
    this.syncLoading()
  }

  /** Built once: a new state only changes the button's visibility, the bar and the programme. */
  private buildProgrammePane(): void {
    const title = el('h2', undefined, 'Programme')
    title.id = 'fest-programme-title'
    this.newActivity.type = 'button'
    this.newActivity.hidden = true
    this.newActivity.dataset.key = NEW_ACTIVITY
    this.newActivity.addEventListener('click', () => this.newActivity.dispatchEvent(
      new CustomEvent<OpenActivity>('open-activity', { detail: { activityId: null, key: NEW_ACTIVITY }, bubbles: true })))
    this.programmePane.setAttribute('aria-labelledby', title.id)
    this.programmePane.append(
      el('div', 'ds-section__header', el('div', 'ds-section__heading', title), el('div', 'ds-section__actions', this.newActivity)),
      this.searchStatus, this.actionStatus, el('div', 'ds-stack', this.filtersBar, this.programme))
  }

  /** Injectable for tests; defaults to the device's localStorage. */
  set viewStore(store: FestViewStore) {
    this.store = store
    this.section = null
    this.syncSection()
  }

  get view(): FestView { return this.currentView }
  set view(view: FestView) {
    this.currentView = view
    for (const notice of this.pending.setView(view)) this.toast({ message: waitlistMessage(notice), waitForAction: true })
    this.changes.setView(view)
    this.entryCounter.view = view
    this.attendance.view = view
    this.update()
    if (this.hasState) return
    this.hasState = true
    this.entryCounter.loading = false
    this.syncLoading()
  }

  /** The connection dropped or could not be made. Not set while the page connects: that is loading. */
  get connectionLost(): boolean { return this.isConnectionLost }
  set connectionLost(lost: boolean) {
    this.isConnectionLost = lost
    this.syncLoading()
  }

  get editionDays(): readonly string[] { return this.days }
  set editionDays(days: readonly string[]) {
    this.days = days
    this.attendance.editionDays = days
    this.update()
  }

  get user(): FestScreenUser | null { return this.currentUser }
  set user(user: FestScreenUser) {
    this.currentUser = user
    this.update()
  }

  /** The offline queue (`ws.pendingCommands()`), read again on every connection change and every state. */
  set queue(commands: ReadonlyArray<QueuedCommand>) {
    this.pending.setQueue(commands)
    this.changes.setQueue(commands)
    this.entryCounter.refresh()
    this.update()
  }

  /** A queued registration the server refused: its « à envoyer » row goes, with the reason. */
  registrationRefused(rejection: FestRejection): void {
    const { registrationId, personName } = (rejection.payload ?? {}) as { registrationId?: unknown; personName?: unknown }
    if (typeof registrationId === 'string') this.pending.rejected(registrationId)
    this.update()
    const message = registrationRefusalMessage(typeof personName === 'string' ? personName : null, new Error(rejection.error))
    if (message !== null) this.toast({ message, waitForAction: true })
  }

  /**
   * A queued cancellation or correction the server refused: its row is back to normal. Told here only
   * when no promise of this screen waits for it (sent before a reload); otherwise the promise tells it, once.
   * The name is the one the row shows again (for a correction whose registration is gone: the new name).
   */
  changeRefused(rejection: FestRejection & { action: string }): void {
    const change = asChange(rejection.action, rejection.payload)
    if (change === null || this.changes.isSent(change)) return
    this.changes.rejected(change)
    this.update()
    this.toastChangeRefusal(change, null, new Error(rejection.error), true)
  }

  /** `known`: the person's name when the change was made, for a cancellation whose registration is gone. */
  private toastChangeRefusal(change: PendingChange, known: string | null, err: unknown, waitForAction: boolean): void {
    const shown = this.registrationById(change.registrationId)
    const personName = shown ? shown.personName : change.kind === 'update' ? change.personName : known
    const message = changeRefusalMessage(change.kind, personName, err)
    if (message !== null) this.toast(waitForAction ? { message, waitForAction } : { message })
  }

  private readonly onPageHide = (): void => this.deletions.commitAll()

  connectedCallback(): void {
    if (!this.segmentedControl) this.build()
    // Leaving the page must not silently cancel a deletion still waiting for its toast.
    window.addEventListener('pagehide', this.onPageHide)
    this.update()
  }

  disconnectedCallback(): void {
    window.removeEventListener('pagehide', this.onPageHide)
  }

  private get isAdmin(): boolean {
    return this.currentUser?.role === 'admin'
  }

  /** The view as if the deletions waiting for their toast were already done. */
  private get shownView(): FestView {
    return withoutPendingFest(this.currentView, { activities: this.deletions.hidden('activity'), slots: this.deletions.hidden('slot') })
  }

  private update(): void {
    const now = this.now()
    const view = this.shownView
    // The chips list every day of the programme, whatever the filters.
    const days = programmeView(view, this.days, { days: new Set(), search: '' }, now).map(g => g.day)
    this.filtersBar.setState({ days, filters: this.filters })
    const pending = this.pending.rows()
    const changes = this.changes.rows()
    this.newActivity.hidden = !this.isAdmin
    const onClear = this.onClearButton()
    this.programme.setState({ view, editionDays: this.days, filters: this.filters, pending, changes, now, admin: this.isAdmin })
    // A row came back in place of the clear button: the focus goes where the button would have sent it.
    if (onClear && !this.onClearButton()) this.filtersBar.focusSearch()
    this.announceSearch(view, now, pending, changes)
    // Only the drawer shown in the ds-drawer: a closed one must not rename it.
    if (this.activityDrawer?.isConnected) {
      this.activityDrawer.editionDays = this.days
      this.activityDrawer.view = view
    }
  }

  /** « Effacer la recherche »: the chosen days stay. */
  private clearSearch(): void {
    this.filters = { ...this.filters, search: '' }
    this.update()
    // Not left to update(): a click does not focus the button in every browser.
    this.filtersBar.focusSearch()
  }

  private onClearButton(): boolean {
    const active = document.activeElement
    return active instanceof HTMLElement && active.dataset.key === CLEAR_FILTERS && this.programme.contains(active)
  }

  /** « 2 créneaux » (for an admin, the activities without slot too), or the empty result; nothing without a search. Changed only when the text does. */
  private announceSearch(view: FestView, now: Date, pending: readonly PendingRegistration[], changes: readonly PendingChange[]): void {
    let text = ''
    if (this.filters.search.trim() !== '') {
      const found = programmeView(view, this.days, this.filters, now, pending, changes).reduce((n, g) => n + g.slots.length, 0)
      text = searchAnnouncement(found, this.isAdmin ? slotlessActivities(view, this.filters).length : 0)
    }
    if (this.searchStatus.textContent !== text) this.searchStatus.textContent = text
  }

  private ensureDrawer(): DsDrawer {
    if (this.drawer) return this.drawer
    const drawer = document.createElement('ds-drawer')
    // The programme is rebuilt by every broadcast: the opener the drawer remembers may be gone.
    drawer.addEventListener('close', () => {
      this.activityDrawer?.remove()
      const target = this.openerNow()
      if (document.activeElement !== target) target.focus()
    })
    this.append(drawer)
    this.drawer = drawer
    return drawer
  }

  private ensureActivityDrawer(): ActivityDrawer {
    if (this.activityDrawer) return this.activityDrawer
    const activityDrawer = document.createElement('activity-drawer')
    activityDrawer.send = (action, payload) => this.send(action, payload)
    activityDrawer.deletions = {
      request: (item, message, refused) => {
        this.deletions.request(item, message, refused)
        if (item.kind === 'activity') this.drawer?.close()
      },
    }
    activityDrawer.addEventListener(HEADING_CHANGE, e => {
      const source = e.currentTarget as HTMLElement
      if (!this.drawer?.body.contains(source)) return
      this.drawer.setAttribute('heading', (e as CustomEvent<{ heading: string }>).detail.heading)
    })
    this.activityDrawer = activityDrawer
    return activityDrawer
  }

  /** The row that opened the drawer, else another one of its activity, else « + Nouvelle activité ». */
  private openerNow(): HTMLElement {
    const { activityId, key } = this.opened
    return this.programme.byKey(key) ?? (activityId === null ? null : this.programme.byActivity(activityId)) ?? this.newActivity
  }

  private openActivity(opened: OpenActivity): void {
    if (!this.isAdmin) return
    const drawer = this.ensureDrawer()
    const activityDrawer = this.ensureActivityDrawer()
    this.opened = opened
    drawer.body.replaceChildren(activityDrawer)
    activityDrawer.activityId = opened.activityId
    activityDrawer.editionDays = this.days
    activityDrawer.view = this.shownView
    drawer.open(this.openerNow())
  }

  private register(slot: SlotRef, personName: string): string {
    const registration: PendingRegistration = { ...slot, registrationId: generateId(), personName }
    this.pending.track(registration)
    // A refusal is told once, by `registrationRefused` (the connection reports every refused queued command).
    this.send('RegisterToActivity', { ...registration }).then(
      () => { this.pending.acknowledged(registration); this.update() },
      () => { this.pending.rejected(registration.registrationId); this.update() },
    )
    this.update()
    return this.online ? `${personName} ajouté·e` : `${personName} à envoyer`
  }

  /**
   * Marks the row until the outcome; a refusal is toasted here (one refused after a reload: by `changeRefused`).
   * It waits behind an open « Annuler », unless that toast is the one it contradicts (`ownToastOpen`).
   */
  private sendChange(action: string, payload: unknown, change: PendingChange, ownToastOpen = () => false): void {
    const known = this.registrationById(change.registrationId)?.personName ?? null
    this.changes.track(change)
    this.send(action, payload).then(
      () => { this.changes.acknowledged(change); this.update() },
      err => { this.changes.rejected(change); this.update(); this.toastChangeRefusal(change, known, err, !ownToastOpen()) },
    )
    this.update()
  }

  /**
   * Offline, a correction's marked row is told to screen readers (online, nothing to say: the row shows it).
   * The region is emptied first and filled on the next turn, so the same text twice is announced twice.
   */
  private announceToSend(text: string): void {
    if (this.online) return
    clearTimeout(this.announceTimer)
    this.actionStatus.textContent = ''
    this.announceTimer = setTimeout(() => { this.actionStatus.textContent = text }, 0)
  }

  /** One toast says it: « Noé désinscrit·e » online, « Noé : désinscription à envoyer » offline. */
  private cancel(slot: SlotRef, registrationId: string): void {
    const personName = this.registrationById(registrationId)?.personName ?? null
    let toastOpen = false
    this.sendChange('CancelRegistration', { ...slot, registrationId }, { kind: 'cancel', registrationId }, () => toastOpen)
    if (personName === null) {
      this.toast({ message: this.online ? 'Inscription retirée' : `${ERASED_NAME} : désinscription à envoyer` })
      return
    }
    const message = this.online ? `${personName} désinscrit·e` : `${personName} : désinscription à envoyer`
    // « Annuler » registers the person again, with the same checks: she may land on the waitlist.
    toastOpen = true
    this.toast({
      message, actionLabel: 'Annuler',
      onAction: () => this.register(slot, personName),
      onClose: () => { toastOpen = false },
    })
  }

  private correct(slot: SlotRef, registrationId: string, personName: string): void {
    this.sendChange('UpdateRegistration', { ...slot, registrationId, personName }, { kind: 'update', registrationId, personName })
    this.announceToSend(`${personName} à envoyer`)
  }

  private registrationById(registrationId: string) {
    for (const activity of this.currentView.activities) {
      for (const slot of activity.slots) {
        const found = slot.registrations.find(r => r.id === registrationId)
        if (found) return found
      }
    }
    return null
  }

  private resolveStore(): FestViewStore {
    this.store ??= new LocalStorageFestViewStore()
    return this.store
  }

  private build(): void {
    this.classList.add('ds-stack')
    const segmented = el('ds-segmented', undefined,
      ...(Object.keys(SECTION_LABELS) as FestSection[]).map(value => {
        const button = el('button', undefined, SECTION_LABELS[value])
        button.value = value
        return button
      }))
    segmented.setAttribute('label', 'Fest')
    segmented.addEventListener('change', e => {
      const section = parseFestSection((e as CustomEvent<{ value: string }>).detail.value)
      this.section = section
      this.resolveStore().save(section)
      this.showSection()
    })
    this.segmentedControl = segmented
    this.replaceChildren(el('h1', 'ds-visually-hidden', 'Fest'), segmented,
      // Tight: the status, once empty, takes no gap above the pane.
      el('div', 'ds-stack ds-stack--tight', this.loadingStatus, this.programmePane, this.entriesPane, this.attendancePane))
    this.syncSection()
  }

  /** The remembered section, loaded once per store. */
  private syncSection(): void {
    if (!this.segmentedControl) return
    this.section ??= this.resolveStore().load()
    this.showSection()
  }

  private syncLoading(): void {
    const text = this.hasState ? '' : this.isConnectionLost
      ? "Hors ligne. Les données s'afficheront au retour de la connexion."
      : 'Chargement…'
    if (this.loadingStatus.textContent !== text) this.loadingStatus.textContent = text
    this.showSection()
  }

  private showSection(): void {
    const section = this.section ?? 'programme'
    this.segmentedControl?.setAttribute('value', section)
    this.programmePane.hidden = !this.hasState || section !== 'programme'
    this.entriesPane.hidden = section !== 'entries'
    this.attendancePane.hidden = !this.hasState || section !== 'attendance'
  }
}

customElements.define('fest-screen', FestScreen)
