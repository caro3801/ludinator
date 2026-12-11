import { CURRENT_EDITION } from '../../../../shared/edition'
import { frenchDateLabel } from '../../../domain/edition/editionDays'
import type { CrewView } from '../../../application/planning/CrewView'
import { capitalize } from '../../../application/planning/format'
import { presenceSummary } from '../../../application/planning/volunteersView'
import { mySlots, myVolunteerId, type MySlotRow } from '../../../application/mySlots/mySlots'
import { openSlots } from '../../../application/mySlots/openSlots'
import { el, icon } from '../planning/dom'

const REFRESH_MS = 60_000

function slotText(row: MySlotRow): string {
  return `${row.postName} · ${row.startTime}–${row.endTime}`
}

function actionButton(label: string, action: string, variant: string, enabled: boolean): HTMLButtonElement {
  const b = el('button', `ds-button ds-button--${variant}`, label)
  b.type = 'button'
  b.dataset.action = action
  b.disabled = !enabled
  return b
}

/**
 * « Mes créneaux »: the staff landing screen. Shows the next slot, the volunteer's slots by day, the
 * open slots entry and their presence. Display only: the action buttons carry `data-action`
 * (`change`, `leave`, `open-slots`, `edit-presence`) and are disabled offline; behaviour is wired separately.
 */
export class MySlotsScreen extends HTMLElement {
  accountId = ''
  userName = ''
  now: () => Date = () => new Date()
  send: (action: string, payload: unknown) => Promise<unknown> = () => Promise.reject(new Error('not connected'))
  notify: (message: string, action?: { label: string; run: () => void }) => void = (message, action) =>
    document.querySelector('app-shell')?.notify(message, action)

  private currentView: CrewView | null = null
  private isOnline = true
  private timer: ReturnType<typeof setInterval> | null = null

  set view(view: CrewView) {
    this.currentView = view
    this.render()
  }

  get view(): CrewView | null {
    return this.currentView
  }

  set online(online: boolean) {
    this.isOnline = online
    this.render()
  }

  get online(): boolean {
    return this.isOnline
  }

  connectedCallback(): void {
    this.timer ??= setInterval(() => this.render(), REFRESH_MS)
    this.render()
  }

  disconnectedCallback(): void {
    if (this.timer !== null) clearInterval(this.timer)
    this.timer = null
  }

  private render(): void {
    if (!this.isConnected || !this.currentView) return
    const view = this.currentView
    const first = this.userName.trim().split(/\s+/)[0] ?? ''
    const children: Node[] = [
      el('h2', undefined, first ? `Bonjour ${first}` : 'Bonjour'),
      el('p', undefined, CURRENT_EDITION.label),
    ]
    const volunteerId = myVolunteerId(view, this.accountId)
    if (volunteerId === null) {
      children.push(this.unlinkedNotice())
    } else {
      if (!this.isOnline) children.push(this.offlineNotice())
      const mine = mySlots(view, volunteerId, this.now())
      children.push(this.nextCard(mine.next))
      if (mine.days.length === 0) children.push(el('p', undefined, "Tu n'as pas encore de créneau."))
      for (const day of mine.days) {
        const label = day.date ? `${capitalize(day.day)} ${frenchDateLabel(day.date, { year: false }).split(' ').slice(1).join(' ')}` : capitalize(day.day)
        children.push(
          el('h3', 'my-slots__day', label),
          el('ul', 'ds-list', ...day.rows.map(row => el('li', undefined, this.row(row)))),
        )
      }
      children.push(
        actionButton(`Créneaux à pourvoir (${openSlots(view, volunteerId).length})`, 'open-slots', 'secondary', this.isOnline),
        el('ul', 'ds-list', el('li', undefined,
          el('div', 'ds-list__item', el('span', 'ds-list__title', 'Ma présence'), el('span', 'ds-list__meta', presenceSummary(view, volunteerId))),
          el('div', 'ds-list__actions', actionButton('Modifier', 'edit-presence', 'ghost', this.isOnline)))),
      )
    }
    const focused = this.focusedAction()
    this.replaceChildren(...children)
    if (focused) this.restoreFocus(focused)
  }

  /** The action button holding focus, identified by `data-action` (+ `data-slot-id`), so a re-render can restore it. */
  private focusedAction(): { action: string; slotId?: string } | null {
    const active = document.activeElement
    if (!(active instanceof HTMLElement) || !this.contains(active) || !active.dataset.action) return null
    return { action: active.dataset.action, slotId: active.dataset.slotId }
  }

  private restoreFocus({ action, slotId }: { action: string; slotId?: string }): void {
    const candidates = [...this.querySelectorAll<HTMLElement>('button[data-action]')]
    const target = candidates.find(b => b.dataset.action === action && b.dataset.slotId === slotId && !(b as HTMLButtonElement).disabled)
    target?.focus()
  }

  private unlinkedNotice(): HTMLElement {
    const notice = el('section', 'ds-notice ds-notice--info')
    const icn = icon('info')
    icn.classList.add('ds-notice__icon')
    notice.append(
      icn,
      el('h3', 'ds-notice__title', "Ton compte n'est pas encore relié à un bénévole"),
      el('p', 'ds-notice__body', 'Un·e responsable doit le relier depuis la page Admin.'),
    )
    return notice
  }

  private offlineNotice(): HTMLElement {
    const notice = el('section', 'ds-notice ds-notice--warning')
    const icn = icon('warning')
    icn.classList.add('ds-notice__icon')
    notice.append(icn, el('p', 'ds-notice__body', 'Hors ligne : reconnecte-toi pour modifier tes créneaux'))
    return notice
  }

  private nextCard(next: { row: MySlotRow; label: string | null } | null): HTMLElement {
    const card = el('div', 'ds-card')
    if (!next) {
      card.append(el('p', 'ds-card__text', 'Plus de créneau prévu'))
      return card
    }
    const { row, label } = next
    if (label) card.append(el('h3', 'ds-card__title', label))
    card.append(el('p', 'ds-card__text', slotText(row)))
    if (row.location) card.append(el('p', 'ds-card__meta', row.location))
    card.append(el('p', 'ds-card__meta', row.colleagues.length > 0 ? `Avec ${row.colleagues.join(', ')}` : 'Seul·e sur ce créneau'))
    const change = actionButton('Changer', 'change', 'secondary', this.isOnline)
    const leave = actionButton('Me retirer', 'leave', 'ghost', this.isOnline)
    change.dataset.slotId = leave.dataset.slotId = row.slotId
    card.append(el('div', 'ds-card__actions', change, leave))
    return card
  }

  private row(row: MySlotRow): HTMLElement {
    const text = slotText(row)
    const item = el('div', row.past ? 'ds-list__item ds-list__item--past' : 'ds-list__item', el('span', 'ds-list__title', text))
    if (row.location) item.append(el('span', 'ds-list__meta', row.location))
    item.dataset.slotId = row.slotId
    if (row.past) {
      item.setAttribute('role', 'group')
      item.setAttribute('aria-label', `${text} (passé)`)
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
