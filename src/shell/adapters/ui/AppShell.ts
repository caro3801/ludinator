import {
  getThemePreference,
  setThemePreference,
  THEME_LABELS,
  THEME_PREFERENCES,
  type ThemePreference,
} from '../../../design-system/index'
import { LocalStorageThemeStore } from '../../../design-system/theme/LocalStorageThemeStore'
import type { ThemeStore } from '../../../design-system/theme/ThemeStore'
import type { DsDrawer } from '../../../design-system/components/DsDrawer'
import type { DsToaster, ToastOptions } from '../../../design-system/components/DsToaster'
import type { CurrentUser } from '../../../auth/domain/CurrentUser'
import { guardedButton } from '../../../shared/ui/guardedButton'
import { ROLE_LABELS } from '../../../shared/auth/role'
import { CURRENT_EDITION } from '../../../shared/edition'
import { activeModule, NAV_ITEMS, type NavItem } from '../../domain/navigation'
import { connectionLabel } from '../../domain/connectionLabel'
import { isAllowed } from '../../domain/roleVisibility'
import type { ConnectionInfo, ConnectionStatusSource } from '../../ports/ConnectionStatusSource'
import type { OfflineQueue } from '../../ports/OfflineQueue'

/**
 * Every online write is queued until its ack, so « connected with a backlog » is normally
 * a few milliseconds long. It is shown (and announced) only when it lasts this long.
 */
export const SYNC_BADGE_DELAY_MS = 1000

/** A blocking state of the whole app, shown as a notice under the app bar. */
export type ShellProblem = 'no-role' | 'unreachable'

export const LOGOUT_REQUESTED = 'logout-requested'
export const PASSKEY_REQUESTED = 'passkey-requested'

export const REJECTED_MESSAGE = "Action refusée : tu n'as pas les droits nécessaires."

interface NoticeContent {
  tone: 'warning' | 'danger'
  icon: 'warning' | 'close'
  title: string
  body: string
  /** Buttons in order; `retry` reloads the page, `logout` asks the page to sign out. */
  actions: ReadonlyArray<{ label: string; kind: 'retry' | 'logout' }>
}

const NOTICES: Readonly<Record<ShellProblem, NoticeContent>> = {
  'no-role': {
    tone: 'warning',
    icon: 'warning',
    title: 'Accès en attente',
    body: "Ton compte n'a pas encore accès à Ludinator. Demande à un·e admin de t'attribuer un rôle.",
    actions: [{ label: 'Réessayer', kind: 'retry' }, { label: 'Se déconnecter', kind: 'logout' }],
  },
  unreachable: {
    tone: 'danger',
    icon: 'close',
    title: "Service d'identification injoignable",
    body: 'Vérifie la connexion puis réessaie.',
    actions: [{ label: 'Réessayer', kind: 'retry' }],
  },
}

let noticeIds = 0

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  node.append(...children)
  return node
}

function icon(name: string, label?: string): HTMLElement {
  const i = document.createElement('ds-icon')
  i.setAttribute('name', name)
  if (label) i.setAttribute('label', label)
  return i
}

/** « 2 actions pas encore envoyées seront perdues. », singular for one. */
function unsentActionsMessage(count: number): string {
  return count === 1
    ? '1 action pas encore envoyée sera perdue.'
    : `${count} actions pas encore envoyées seront perdues.`
}

function isThemePreference(value: string): value is ThemePreference {
  return (THEME_PREFERENCES as readonly string[]).includes(value)
}

/**
 * Shared page shell: app bar (brand, module tabs, edition, connection badge, « Moi »),
 * the blocking problem notice, bottom navigation for phones, the « Moi » drawer (user, theme,
 * administration for an admin, sign-out) and the page's toaster.
 * Light DOM, built once on first connection; only design-system bricks and classes.
 */
export class AppShell extends HTMLElement {
  private source: ConnectionStatusSource | null = null
  private info: ConnectionInfo | null = null
  private store?: ThemeStore
  private statusRegion?: HTMLElement
  private drawer?: DsDrawer
  private themeChoice?: HTMLElement
  private noticeSlot?: HTMLElement
  private readonly toaster: DsToaster = document.createElement('ds-toaster')
  private pendingBadge?: ReturnType<typeof setTimeout>
  private currentUser: CurrentUser | null = null
  private currentPending: { name: string } | null = null
  private currentProblem: ShellProblem | null = null
  private readonly noticeTitleId = `app-shell-notice-title-${++noticeIds}`
  private readonly logoutTitleId = `app-shell-logout-title-${noticeIds}`
  /** Gives « Se déconnecter » back in place of the shown confirmation; null when none is shown. */
  private dismissLogoutConfirmation: (() => void) | null = null
  private passkeyButton: HTMLButtonElement | null = null
  private logoutEl: HTMLButtonElement | null = null

  /** The account's offline queue (the page's WsClient, or its stored queue on a no-role page), checked at sign-out. */
  offlineQueue: OfflineQueue | null = null

  /** What « Réessayer » does on the notices; injectable for tests. */
  reload: () => void = () => location.reload()

  get user(): CurrentUser | null {
    return this.currentUser
  }

  get pendingAccount(): { name: string } | null {
    return this.currentPending
  }

  /** A signed-in account still without a role (no-role page): name, theme and sign-out in « Moi ». A user wins. */
  set pendingAccount(account: { name: string } | null) {
    this.currentPending = account
    this.renderMe()
  }

  /** The signed-in user: name and role in « Moi », « Se déconnecter », « Administration » for an admin. */
  set user(user: CurrentUser | null) {
    this.currentUser = user
    this.renderMe()
  }

  get problem(): ShellProblem | null {
    return this.currentProblem
  }

  set problem(problem: ShellProblem | null) {
    this.currentProblem = problem
    this.renderNotice()
  }

  /**
   * The server refused a command (role): say so, never lose it silently. It waits behind an open « Annuler »:
   * replacing it would send the deletion it can still cancel.
   */
  notifyRejected(): void {
    this.toast({ message: REJECTED_MESSAGE, waitForAction: true })
  }

  /** A passing message from a screen (« Crew réinitialisé »), on the page's single toaster. */
  notify(message: string, action?: { label: string; run: () => void }): void {
    this.toaster.show(action ? { message, actionLabel: action.label, onAction: action.run } : { message })
  }

  /** A screen's toast with its own options (action, onClose…), on the page's single toaster. */
  toast(options: ToastOptions): void {
    this.toaster.show(options)
  }

  /** Theme persistence port; defaults to localStorage. Set before connection to inject. */
  get themeStore(): ThemeStore {
    this.store ??= new LocalStorageThemeStore()
    return this.store
  }

  set themeStore(store: ThemeStore) {
    this.store = store
  }

  get connection(): ConnectionStatusSource | null {
    return this.source
  }

  /** The last source set wins: events from a replaced source are ignored. `null` hides the badge. */
  set connection(source: ConnectionStatusSource | null) {
    if (source === this.source) return
    this.source = source
    this.cancelPendingBadge()
    this.info = null
    this.renderBadge()
    source?.onConnectionChange(info => {
      if (this.source !== source) return
      this.onConnectionInfo(info)
    })
  }

  connectedCallback(): void {
    if (this.drawer) return
    this.render()
  }

  disconnectedCallback(): void {
    this.cancelPendingBadge()
  }

  /** Offline and back-to-normal show at once; a connected backlog only once it has lasted SYNC_BADGE_DELAY_MS. */
  private onConnectionInfo(info: ConnectionInfo): void {
    this.cancelPendingBadge()
    if (info.connected && info.queueLength > 0) {
      this.pendingBadge = setTimeout(() => {
        this.pendingBadge = undefined
        this.info = info
        this.renderBadge()
      }, SYNC_BADGE_DELAY_MS)
      return
    }
    this.info = info
    this.renderBadge()
  }

  private cancelPendingBadge(): void {
    if (this.pendingBadge === undefined) return
    clearTimeout(this.pendingBadge)
    this.pendingBadge = undefined
  }

  private get pathname(): string {
    return this.getAttribute('pathname') ?? location.pathname
  }

  private render(): void {
    // The shell must not box its sticky app bar (design system: .ds-app-bar-host).
    this.classList.add('ds-app-bar-host')
    const active = activeModule(this.pathname)
    this.drawer = this.meDrawer()
    this.noticeSlot = el('div', 'ds-notice-slot')
    this.replaceChildren(this.appBar(active), this.noticeSlot, this.bottomNav(active), this.drawer, this.toaster)
    this.renderBadge()
    this.renderMe()
    this.renderNotice()
  }

  private requestLogout(): void {
    this.dispatchEvent(new CustomEvent(LOGOUT_REQUESTED, { bubbles: true, composed: true }))
  }

  private renderNotice(): void {
    if (!this.noticeSlot) return
    if (this.currentProblem === null) {
      this.noticeSlot.replaceChildren()
      return
    }
    const content = NOTICES[this.currentProblem]
    const iconEl = icon(content.icon)
    iconEl.classList.add('ds-notice__icon')
    const title = el('h2', 'ds-notice__title', content.title)
    title.id = this.noticeTitleId
    // Inserted on the fly: focusing its title moves the reader there and announces it.
    title.tabIndex = -1
    const actions = content.actions.map(({ label, kind }) => {
      const button = el('button', 'ds-button ds-button--secondary', label)
      button.type = 'button'
      button.addEventListener('click', () => (kind === 'logout' ? this.askLogout(button) : this.reload()))
      return button
    })
    const section = el('section', `ds-notice ds-notice--${content.tone}`,
      iconEl, title, el('p', 'ds-notice__body', content.body), el('div', 'ds-notice__actions', ...actions))
    section.setAttribute('aria-labelledby', title.id)
    this.noticeSlot.replaceChildren(section)
    if (this.isConnected) title.focus()
  }

  /** « Moi » content: identity and links follow the user; the theme choice is kept as is. */
  private renderMe(): void {
    if (!this.drawer || !this.themeChoice) return
    const user = this.currentUser
    if (!user) {
      if (!this.currentPending) {
        this.drawer.body.replaceChildren(this.themeChoice)
        return
      }
      const pending = el('div', 'ds-list__item',
        el('span', 'ds-list__title', this.currentPending.name), el('span', 'ds-list__meta', 'Compte en attente'))
      this.drawer.body.replaceChildren(el('ul', 'ds-list', el('li', undefined, pending)), this.themeChoice, this.logoutButton())
      return
    }
    const identity = el('div', 'ds-list__item',
      el('span', 'ds-list__title', user.name), el('span', 'ds-list__meta', ROLE_LABELS[user.role]))
    const items: HTMLElement[] = [el('li', undefined, identity)]
    if (isAllowed('admin', user.role)) {
      const admin = el('a', 'ds-list__item ds-list__item--open', el('span', 'ds-list__title', 'Administration'))
      admin.href = '/admin.html'
      items.push(el('li', undefined, admin))
    }
    this.drawer.body.replaceChildren(el('ul', 'ds-list', ...items), this.themeChoice, this.passkeyAction(), this.logoutButton())
  }

  private get online(): boolean {
    return this.info?.connected !== false
  }

  /** Registering a passkey goes through Keycloak: offline it stays focusable but does nothing. */
  private passkeyAction(): HTMLButtonElement {
    const button = guardedButton('Ajouter une passkey', 'secondary', this.online, () =>
      this.dispatchEvent(new CustomEvent(PASSKEY_REQUESTED, { bubbles: true, composed: true })))
    this.passkeyButton = button
    return button
  }

  private logoutButton(): HTMLButtonElement {
    const logout = el('button', 'ds-button ds-button--secondary', 'Se déconnecter')
    logout.type = 'button'
    logout.addEventListener('click', () => this.askLogout())
    this.logoutEl = logout
    return logout
  }

  /**
   * Sign-out never leaves the queue behind: empty, its key is removed and the sign-out goes on;
   * otherwise « Moi » asks first, since the unsent actions will be lost.
   */
  private askLogout(opener?: HTMLElement): void {
    const queue = this.offlineQueue
    const count = queue?.pendingCommands().length ?? 0
    if (!queue || count === 0) {
      queue?.discardQueue()
      this.requestLogout()
      return
    }
    // From the « Accès en attente » notice: the confirmation lives in « Moi », opened over the page.
    if (opener && !this.drawer?.contains(opener)) this.openMe(opener)
    this.showLogoutConfirmation(queue, count)
  }

  /** Inline confirmation (design-system notice) in place of « Se déconnecter »; « Annuler » gives it back. */
  private showLogoutConfirmation(queue: OfflineQueue, count: number): void {
    const logout = this.logoutEl
    if (!logout?.isConnected) return
    const title = el('h3', 'ds-notice__title', unsentActionsMessage(count))
    title.id = this.logoutTitleId
    // Focus lands on the title so the warning is read; Tab then reaches « Se déconnecter quand même ».
    title.tabIndex = -1
    const confirm = el('button', 'ds-button ds-button--danger', 'Se déconnecter quand même')
    confirm.type = 'button'
    confirm.addEventListener('click', () => {
      queue.discardQueue()
      this.requestLogout()
    })
    const cancel = el('button', 'ds-button ds-button--secondary', 'Annuler')
    cancel.type = 'button'
    const iconEl = icon('warning')
    iconEl.classList.add('ds-notice__icon')
    const notice = el('section', 'ds-notice ds-notice--warning', iconEl, title, el('div', 'ds-notice__actions', confirm, cancel))
    notice.setAttribute('aria-labelledby', title.id)
    const dismiss = (): void => {
      if (this.dismissLogoutConfirmation === dismiss) this.dismissLogoutConfirmation = null
      if (notice.isConnected) notice.replaceWith(logout)
    }
    this.dismissLogoutConfirmation = dismiss
    cancel.addEventListener('click', () => {
      dismiss()
      logout.focus()
    })
    logout.replaceWith(notice)
    title.focus()
  }

  /** The live region is permanent; only its content changes, so each change is announced (WCAG 4.1.3). */
  private renderBadge(): void {
    if (this.passkeyButton) {
      if (this.online) this.passkeyButton.removeAttribute('aria-disabled')
      else this.passkeyButton.setAttribute('aria-disabled', 'true')
    }
    if (!this.statusRegion) return
    const label = this.info ? connectionLabel(this.info) : null
    if (label === null) {
      this.statusRegion.replaceChildren()
      return
    }
    const badge = el('ds-status', undefined, el('span', undefined, label))
    badge.setAttribute('tone', 'warning')
    this.statusRegion.replaceChildren(badge)
  }

  private openMe(opener: HTMLElement): void {
    this.drawer?.open(opener)
  }

  private navLink(className: string, item: NavItem, active: string | null): HTMLAnchorElement {
    const a = el('a', className, icon(item.icon), el('span', undefined, item.label))
    a.href = item.href
    if (item.id === active) a.setAttribute('aria-current', 'page')
    return a
  }

  private appBar(active: string | null): HTMLElement {
    const brand = el('a', 'ds-app-bar__brand', 'Ludinator')
    brand.href = '/'

    const list = el('ul', 'ds-nav__list', ...NAV_ITEMS.map(item => el('li', undefined, this.navLink('ds-nav__link', item, active))))
    const nav = el('nav', 'ds-app-bar__nav ds-nav', list)
    nav.setAttribute('aria-label', 'Modules')

    this.statusRegion = el('div')
    this.statusRegion.setAttribute('role', 'status')
    const meta = el('div', 'ds-app-bar__meta', el('span', undefined, CURRENT_EDITION.label), this.statusRegion)

    const me = el('button', 'ds-button ds-button--ghost ds-button--icon', icon('user-circle', 'Moi'))
    me.type = 'button'
    me.addEventListener('click', () => this.openMe(me))
    const actions = el('div', 'ds-app-bar__actions', me)

    return el('header', 'ds-app-bar', brand, nav, meta, actions)
  }

  private bottomNav(active: string | null): HTMLElement {
    const me = el('button', 'ds-bottom-nav__item', icon('user-circle'), el('span', undefined, 'Moi'))
    me.type = 'button'
    me.addEventListener('click', () => this.openMe(me))
    const nav = el('nav', 'ds-bottom-nav', ...NAV_ITEMS.map(item => this.navLink('ds-bottom-nav__item', item, active)), me)
    nav.setAttribute('aria-label', 'Navigation principale')
    return nav
  }

  private meDrawer(): DsDrawer {
    const segmented = el('ds-segmented', undefined, ...THEME_PREFERENCES.map(pref => {
      const option = el('button', undefined, THEME_LABELS[pref])
      option.type = 'button'
      option.value = pref
      return option
    }))
    segmented.setAttribute('label', 'Thème')
    segmented.setAttribute('value', getThemePreference(this.themeStore))
    segmented.addEventListener('change', e => {
      const value = (e as CustomEvent<{ value: string }>).detail.value
      if (isThemePreference(value)) setThemePreference(value, this.themeStore)
    })

    this.themeChoice = segmented

    const drawer = el('ds-drawer')
    drawer.setAttribute('heading', 'Moi')
    drawer.body.append(segmented)
    // The count of unsent actions is only true when asked: closing « Moi » drops the confirmation,
    // so each opening starts from « Se déconnecter » and asks again.
    drawer.addEventListener('close', e => {
      if (e.target === drawer) this.dismissLogoutConfirmation?.()
    })
    return drawer
  }
}

if (!customElements.get('app-shell')) customElements.define('app-shell', AppShell)

declare global {
  interface HTMLElementTagNameMap {
    'app-shell': AppShell
  }
}
