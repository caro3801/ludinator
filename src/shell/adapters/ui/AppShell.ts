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
import { CURRENT_EDITION } from '../../../shared/edition'
import { activeModule, NAV_ITEMS, type NavItem } from '../../domain/navigation'
import { connectionLabel } from '../../domain/connectionLabel'
import type { ConnectionInfo, ConnectionStatusSource } from '../../ports/ConnectionStatusSource'

/**
 * Every online write is queued until its ack, so « connected with a backlog » is normally
 * a few milliseconds long. It is shown (and announced) only when it lasts this long.
 */
export const SYNC_BADGE_DELAY_MS = 1000

const ME_LINKS: ReadonlyArray<{ label: string; href: string }> = [
  { label: 'Administration', href: '/admin.html' },
  { label: 'Modifier le planning Crew', href: '/update.html' },
]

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

function isThemePreference(value: string): value is ThemePreference {
  return (THEME_PREFERENCES as readonly string[]).includes(value)
}

/**
 * Shared page shell: app bar (brand, module tabs, edition, connection badge, « Moi »),
 * bottom navigation for phones and the « Moi » drawer (theme, admin links).
 * Light DOM, built once on first connection; only design-system bricks and classes.
 */
export class AppShell extends HTMLElement {
  private source: ConnectionStatusSource | null = null
  private info: ConnectionInfo | null = null
  private store?: ThemeStore
  private statusRegion?: HTMLElement
  private drawer?: DsDrawer
  private pendingBadge?: ReturnType<typeof setTimeout>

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
    this.replaceChildren(this.appBar(active), this.bottomNav(active), this.drawer)
    this.renderBadge()
  }

  /** The live region is permanent; only its content changes, so each change is announced (WCAG 4.1.3). */
  private renderBadge(): void {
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

    const links = el('ul', 'ds-list', ...ME_LINKS.map(({ label, href }) => {
      const a = el('a', 'ds-list__item', el('span', 'ds-list__title', label))
      a.href = href
      return el('li', undefined, a)
    }))

    const drawer = el('ds-drawer')
    drawer.setAttribute('heading', 'Moi')
    drawer.body.append(segmented, links)
    return drawer
  }
}

if (!customElements.get('app-shell')) customElements.define('app-shell', AppShell)

declare global {
  interface HTMLElementTagNameMap {
    'app-shell': AppShell
  }
}
