import { CURRENT_EDITION } from '../../../../shared/edition'
import { frenchDateLabel, festivalDays } from '../../../../shared/edition/editionDays'
import type { CrewView } from '../../../application/planning/CrewView'
import { capitalize } from '../../../application/planning/format'
import { presenceSummary } from '../../../application/planning/volunteersView'
import { mySlots, myVolunteerId, type MySlotRow } from '../../../application/mySlots/mySlots'
import { openSlots, changeCandidates } from '../../../application/mySlots/openSlots'
import { mySlotsErrorMessage } from '../../../application/mySlots/mySlotsErrors'
import { el, icon, parts, section } from '../../../../shared/ui/dom'
import { PresenceEditor } from '../planning/PresenceEditor'
import '../planning/PresenceEditor'
import '../../../../design-system/components/DsDrawer'
import type { DsDrawer } from '../../../../design-system/components/DsDrawer'
import { ChangeSlotDrawer } from './ChangeSlotDrawer'
import './ChangeSlotDrawer'
import { OpenSlotsDrawer } from './OpenSlotsDrawer'
import './OpenSlotsDrawer'
import { guardedButton } from '../../../../shared/ui/guardedButton'

const REFRESH_MS = 60_000
let nextScreenId = 0

interface SlotWindow { postName: string; startTime: string; endTime: string }

/** For a sentence or an accessible name; on screen, `windowFacts`. */
function windowText(row: SlotWindow): string {
  return `${row.postName} ${row.startTime}–${row.endTime}`
}

function windowFacts(className: string, row: SlotWindow): HTMLElement {
  return parts(className, row.postName, `${row.startTime}–${row.endTime}`)
}

function actionButton(label: string, action: string, variant: string, enabled: boolean, run: () => void): HTMLButtonElement {
  const b = guardedButton(label, variant, enabled, run)
  b.dataset.action = action
  return b
}

/**
 * « Mes créneaux »: the staff landing screen. Shows the next slot, the volunteer's slots by day, the
 * open slots entry and their presence. Action buttons carry `data-action`
 * (`change`, `leave`, `open-slots`, `edit-presence`); all but the presence one are unavailable offline and
 * while sending (aria-disabled, still focusable, so keyboard focus survives every re-render).
 */
export class MySlotsScreen extends HTMLElement {
  accountId = ''
  userName = ''
  now: () => Date = () => new Date()
  send: (action: string, payload: unknown) => Promise<unknown> = () => Promise.reject(new Error('not connected'))
  notify: (message: string, action?: { label: string; run: () => void }) => void = (message, action) =>
    document.querySelector('app-shell')?.notify(message, action)

  /** SetVolunteerPresence goes through the offline queue (`ws.send`): it is an indication, not a seat. */
  sendPresence: (payload: unknown) => Promise<unknown> = () => Promise.reject(new Error('not connected'))

  private currentView: CrewView | null = null
  private content = el('div', 'ds-sections')
  private overlays = el('div')
  private busy = new Set<string>()
  private changeFrom: string | null = null
  private lastChangeFrom: string | null = null
  private changeDrawer?: { host: DsDrawer; content: ChangeSlotDrawer }
  private openDrawer?: { host: DsDrawer; content: OpenSlotsDrawer }
  private presenceDrawer?: { host: DsDrawer; editor: PresenceEditor }
  private isOnline = true
  /** Whether the last render showed a linked volunteer: losing the link mid-session moves focus to the notice. */
  private wasLinked = false
  /** Prefix of the ids of this screen's titles. */
  private readonly idPrefix = `my-slots-${nextScreenId++}`
  private timer: ReturnType<typeof setInterval> | null = null

  set view(view: CrewView) {
    this.currentView = view
    this.render({ newView: true })
  }

  get view(): CrewView | null {
    return this.currentView
  }

  set online(online: boolean) {
    if (online === this.isOnline) return
    this.isOnline = online
    this.render()
  }

  get online(): boolean {
    return this.isOnline
  }

  connectedCallback(): void {
    if (this.content.parentNode !== this) this.replaceChildren(this.content, this.overlays)
    this.timer ??= setInterval(() => this.render(), REFRESH_MS)
    this.render()
  }

  disconnectedCallback(): void {
    if (this.timer !== null) clearInterval(this.timer)
    this.timer = null
  }

  /** `newView`: a projected state arrived (only then is the presence editor refilled, see refreshDrawers). */
  private render({ newView = false }: { newView?: boolean } = {}): void {
    if (!this.isConnected || !this.currentView) return
    const view = this.currentView
    const first = this.userName.trim().split(/\s+/)[0] ?? ''
    const intro = el('div', 'ds-stack', el('p', undefined, CURRENT_EDITION.label))
    const children = [section(`${this.idPrefix}-hello`, el('h2', undefined, first ? `Bonjour ${first}` : 'Bonjour'), intro)]
    const volunteerId = myVolunteerId(view, this.accountId)
    if (volunteerId === null) {
      intro.append(this.unlinkedNotice())
    } else {
      if (!this.isOnline) intro.append(this.offlineNotice())
      const mine = mySlots(view, volunteerId, this.now())
      intro.append(this.nextCard(mine.next))
      if (mine.days.length === 0) intro.append(el('p', undefined, "Tu n'as pas encore de créneau."))
      for (const [i, day] of mine.days.entries()) {
        const label = day.date ? `${capitalize(day.day)} ${frenchDateLabel(day.date, { year: false }).split(' ').slice(1).join(' ')}` : capitalize(day.day)
        children.push(section(`${this.idPrefix}-day-${i}`,
          el('h3', undefined, label),
          el('ul', 'ds-list', ...day.rows.map(row => el('li', undefined, this.row(row), ...(row.past ? [] : [el('div', 'ds-list__actions', this.leaveButton(row, 'row'))])))),
        ))
      }
      const openButton: HTMLButtonElement = actionButton(`Créneaux à pourvoir (${openSlots(view, volunteerId).length})`, 'open-slots', 'secondary', this.isOnline, () => this.openOpenSlots(openButton))
      const presenceButton: HTMLButtonElement = actionButton('Modifier', 'edit-presence', 'ghost', true, () => this.openPresence(presenceButton))
      children.push(el('div', 'ds-stack',
        openButton,
        el('ul', 'ds-list', el('li', undefined,
          el('div', 'ds-list__item', el('span', 'ds-list__title', 'Ma présence'), el('span', 'ds-list__meta', presenceSummary(view, volunteerId))),
          el('div', 'ds-list__actions', presenceButton))),
      ))
    }
    const lostLink = volunteerId === null && this.wasLinked
    this.wasLinked = volunteerId !== null
    const focused = this.focusedAction()
    this.content.replaceChildren(...children)
    this.refreshDrawers(volunteerId, newView)
    if (lostLink) this.content.querySelector<HTMLElement>('.ds-notice__title')?.focus()
    else if (focused) this.restoreFocus(focused, { fallback: true })
  }

  // --- drawers ------------------------------------------------------------------------------

  private drawerHost(heading: string, content: Node, focusTargets: () => Array<{ action: string; slotId?: string }>): DsDrawer {
    const host = document.createElement('ds-drawer')
    host.setAttribute('heading', heading)
    // Every render rebuilds the opener button: the drawer's remembered opener is usually gone by now.
    host.addEventListener('close', () => {
      for (const t of focusTargets()) {
        this.restoreFocus({ action: t.action, slotId: t.slotId })
        if (document.activeElement instanceof HTMLElement && this.contains(document.activeElement) && document.activeElement.dataset.action === t.action) return
      }
    })
    host.append(content)
    this.overlays.append(host)
    return host
  }

  /**
   * Keeps every created drawer in line with the latest view and connection state. The presence editor
   * is refilled only from a new projected view: its optimistic choice must survive connection, busy and
   * ticker renders (ws.send notifies the connection state synchronously when it queues the command).
   */
  private refreshDrawers(volunteerId: string | null, newView = false): void {
    const view = this.currentView
    if (!view) return
    if (volunteerId === null) {
      // No volunteer any more: every drawer action would be refused (forbidden).
      this.changeFrom = null
      for (const drawer of [this.changeDrawer, this.openDrawer, this.presenceDrawer]) drawer?.host.close()
      return
    }
    if (this.changeDrawer) {
      const from = this.changeFrom
      const stillMine = from !== null && (view.schedule?.assignments ?? []).some(a => a.slotId === from && a.volunteerId === volunteerId)
      if (from !== null && stillMine) this.changeDrawer.content.candidates = changeCandidates(view, volunteerId, from)
      else if (from !== null) { this.changeDrawer.host.close(); this.changeFrom = null }
      this.changeDrawer.content.online = this.isOnline
    }
    if (this.openDrawer) {
      this.openDrawer.content.slots = openSlots(view, volunteerId)
      this.openDrawer.content.online = this.isOnline
    }
    if (this.presenceDrawer && newView) this.fillPresence(this.presenceDrawer.editor, view, volunteerId)
  }

  private fillPresence(editor: PresenceEditor, view: CrewView, volunteerId: string): void {
    editor.days = festivalDays(view.editionDays, view.posts.flatMap(p => p.slots.map(s => s.window.day)))
    editor.presences = view.presences[volunteerId] ?? {}
  }

  private openChange(slotId: string, opener: HTMLElement): void {
    const view = this.currentView
    const volunteerId = view ? myVolunteerId(view, this.accountId) : null
    const row = view && volunteerId !== null ? this.myRows(view, volunteerId).find(r => r.slotId === slotId) : undefined
    if (!view || volunteerId === null || !row) return
    if (!this.changeDrawer) {
      const content = document.createElement('change-slot-drawer')
      this.changeDrawer = { host: this.drawerHost('', content, () => [{ action: 'change', slotId: this.lastChangeFrom ?? undefined }, { action: 'change', slotId: this.nextChangeSlotId() }]), content }
    }
    this.changeFrom = slotId
    this.lastChangeFrom = slotId
    this.changeDrawer.content.onPick = toSlotId => this.move(slotId, toSlotId)
    this.changeDrawer.host.setAttribute('heading', `Changer : ${row.postName} ${row.startTime}–${row.endTime}`)
    this.refreshDrawers(volunteerId)
    this.changeDrawer.host.open(opener)
  }

  private openOpenSlots(opener: HTMLElement): void {
    if (!this.openDrawer) {
      const content = document.createElement('open-slots-drawer')
      content.onTake = slotId => this.take(slotId)
      this.openDrawer = { host: this.drawerHost('Créneaux à pourvoir', content, () => [{ action: 'open-slots' }]), content }
    }
    this.refreshDrawers(this.currentView ? myVolunteerId(this.currentView, this.accountId) : null)
    this.openDrawer.host.open(opener)
  }

  private openPresence(opener: HTMLElement): void {
    const view = this.currentView
    const volunteerId = view ? myVolunteerId(view, this.accountId) : null
    if (!view || volunteerId === null) return
    if (!this.presenceDrawer) {
      const editor = document.createElement('presence-editor')
      this.presenceDrawer = { host: this.drawerHost('Ma présence', editor, () => [{ action: 'edit-presence' }]), editor }
    }
    const { host, editor } = this.presenceDrawer
    editor.onChange = (day, presence) => {
      const id = this.currentView ? myVolunteerId(this.currentView, this.accountId) : null
      if (id === null) return
      this.sendPresence({ volunteerId: id, day, presence }).catch(err => this.notify(mySlotsErrorMessage(err)))
    }
    this.fillPresence(editor, view, volunteerId)
    host.open(opener)
  }

  // --- commands -----------------------------------------------------------------------------

  private myRows(view: CrewView, volunteerId: string): MySlotRow[] {
    return mySlots(view, volunteerId, this.now()).days.flatMap(d => d.rows)
  }

  /** Runs one command: one at a time per key, errors become a toast. Resolves true on success. */
  private async run(key: string, action: string, payload: unknown): Promise<boolean> {
    if (this.busy.has(key)) return false
    this.busy.add(key)
    this.render()
    try {
      await this.send(action, payload)
      return true
    } catch (err) {
      this.notify(mySlotsErrorMessage(err))
      return false
    } finally {
      this.busy.delete(key)
      this.render()
    }
  }

  private slotInfo(slotId: string): { postName: string; startTime: string; endTime: string } | undefined {
    for (const post of this.currentView?.posts ?? []) {
      const slot = post.slots.find(s => s.id === slotId)
      if (slot) return { postName: post.name, startTime: slot.window.startTime, endTime: slot.window.endTime }
    }
    return undefined
  }

  private async leave(slotId: string): Promise<void> {
    const info = this.slotInfo(slotId)
    if (!(await this.run(`leave:${slotId}`, 'LeaveSlot', { slotId }))) return
    this.notify(`Tu as quitté ${info ? windowText(info) : 'le créneau'}`, {
      label: 'Annuler',
      run: () => { void this.run(`undo:${slotId}`, 'TakeSlot', { slotId }) },
    })
  }

  private async take(slotId: string): Promise<void> {
    const info = this.slotInfo(slotId)
    if (await this.run(`take:${slotId}`, 'TakeSlot', { slotId }) && info) this.notify(`Tu es sur ${windowText(info)}`)
  }

  private async move(fromSlotId: string, toSlotId: string): Promise<void> {
    const info = this.slotInfo(toSlotId)
    if (!(await this.run(`move:${toSlotId}`, 'MoveToSlot', { fromSlotId, toSlotId }))) return
    this.changeDrawer?.host.close()
    this.changeFrom = null
    if (info) this.notify(`Tu es maintenant sur ${windowText(info)}`)
  }

  /** The slot id of the (single) card Changer button now on screen, when the one we opened from is gone. */
  private nextChangeSlotId(): string | undefined {
    return this.querySelector<HTMLElement>('button[data-action="change"]')?.dataset.slotId
  }

  /** The action button holding focus, identified by `data-action` (+ `data-slot-id`), so a re-render can restore it. */
  private focusedAction(): { action: string; slotId?: string; where?: string } | null {
    const active = document.activeElement
    if (!(active instanceof HTMLElement) || !this.contains(active) || !active.dataset.action) return null
    return { action: active.dataset.action, slotId: active.dataset.slotId, where: active.dataset.where }
  }

  /**
   * Focuses the action button matching `data-action` (+ slot, + place). With `fallback`, a button that
   * is gone (e.g. its row was left) hands focus to the screen heading rather than to <body>.
   */
  private restoreFocus({ action, slotId, where }: { action: string; slotId?: string; where?: string }, { fallback = false } = {}): void {
    const candidates = [...this.querySelectorAll<HTMLElement>('button[data-action]')]
    const target = candidates.find(b => b.dataset.action === action && b.dataset.slotId === slotId && b.dataset.where === where)
    if (target) return target.focus()
    if (!fallback) return
    const heading = this.content.querySelector<HTMLElement>('h2')
    if (!heading) return
    heading.tabIndex = -1
    heading.focus()
  }

  /** A design-system Message: icon and title carry the information, the section is named by its title. */
  private notice(tone: 'info' | 'warning', title: string, body: string): HTMLElement {
    const notice = el('section', `ds-notice ds-notice--${tone}`)
    const icn = icon(tone)
    icn.classList.add('ds-notice__icon')
    const heading = el('h3', 'ds-notice__title', title)
    heading.id = `${this.idPrefix}-notice`
    heading.tabIndex = -1 // focused when the message appears mid-session (lost link)
    notice.setAttribute('aria-labelledby', heading.id)
    notice.append(icn, heading, el('p', 'ds-notice__body', body))
    return notice
  }

  private unlinkedNotice(): HTMLElement {
    return this.notice('info', "Ton compte n'est pas encore relié à un bénévole", 'Un·e responsable doit le relier depuis la page Admin.')
  }

  /** Not focused when it appears: the shell status already announces « Hors ligne », and a flapping link must not steal focus. */
  private offlineNotice(): HTMLElement {
    return this.notice('warning', 'Hors ligne', 'Hors ligne : reconnecte-toi pour modifier tes créneaux')
  }

  private nextCard(next: { row: MySlotRow; label: string | null } | null): HTMLElement {
    const card = el('div', 'ds-card')
    if (!next) {
      card.append(el('p', 'ds-card__text', 'Plus de créneau prévu'))
      return card
    }
    const { row, label } = next
    if (label) card.append(el('h3', 'ds-card__title', label))
    card.append(windowFacts('ds-card__text', row))
    if (row.location) card.append(el('p', 'ds-card__meta', row.location))
    card.append(el('p', 'ds-card__meta', row.colleagues.length > 0 ? `Avec ${row.colleagues.join(', ')}` : 'Seul·e sur ce créneau'))
    const change: HTMLButtonElement = actionButton('Changer', 'change', 'secondary', this.isOnline, () => this.openChange(row.slotId, change))
    change.dataset.slotId = row.slotId
    card.append(el('div', 'ds-card__actions', change, this.leaveButton(row, 'card')))
    return card
  }

  private leaveButton(row: MySlotRow, where: 'card' | 'row'): HTMLButtonElement {
    const leave = actionButton('Me retirer', 'leave', 'ghost', this.isOnline && !this.busy.has(`leave:${row.slotId}`), () => { void this.leave(row.slotId) })
    leave.dataset.slotId = row.slotId
    leave.dataset.where = where
    leave.setAttribute('aria-label', `Me retirer de ${row.postName} ${row.day} ${row.startTime}–${row.endTime}`)
    return leave
  }

  private row(row: MySlotRow): HTMLElement {
    const item = el('div', row.past ? 'ds-list__item ds-list__item--past' : 'ds-list__item', windowFacts('ds-list__title', row))
    if (row.location) item.append(el('span', 'ds-list__meta', row.location))
    if (row.past) item.append(el('span', 'ds-list__meta', 'Terminé')) // the past state is never told by colour alone
    item.dataset.slotId = row.slotId
    if (row.past) {
      item.setAttribute('role', 'group')
      item.setAttribute('aria-label', `${windowText(row)} (passé)`)
    }
    return item
  }
}

if (!customElements.get('my-slots-screen')) customElements.define('my-slots-screen', MySlotsScreen)

declare global {
  interface HTMLElementTagNameMap {
    'my-slots-screen': MySlotsScreen
  }
}
