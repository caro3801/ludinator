import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import axe from 'axe-core'
import './AppShell'
import type { AppShell } from './AppShell'
import type { ConnectionInfo, ConnectionStatusSource } from '../../ports/ConnectionStatusSource'
import type { ThemePreference } from '../../../design-system/index'
import type { ThemeStore } from '../../../design-system/theme/ThemeStore'
import type { DsSegmented } from '../../../design-system/components/DsSegmented'

beforeAll(() => {
  const proto = HTMLDialogElement.prototype
  if (!proto.showModal) {
    proto.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  }
  if (!proto.close) {
    proto.close = function (this: HTMLDialogElement) {
      if (!this.hasAttribute('open')) return
      this.removeAttribute('open')
      queueMicrotask(() => this.dispatchEvent(new Event('close')))
    }
  }
})

class MemoryThemeStore implements ThemeStore {
  constructor(private value: ThemePreference = 'auto') {}
  load(): ThemePreference { return this.value }
  save(preference: ThemePreference): void { this.value = preference }
}

class FakeSource implements ConnectionStatusSource {
  private callbacks: Array<(info: ConnectionInfo) => void> = []
  onConnectionChange(callback: (info: ConnectionInfo) => void): void { this.callbacks.push(callback) }
  emit(info: ConnectionInfo): void { for (const cb of this.callbacks) cb(info) }
}

function mount(pathname = '/', store: ThemeStore = new MemoryThemeStore()): AppShell {
  const shell = document.createElement('app-shell')
  shell.setAttribute('pathname', pathname)
  shell.themeStore = store
  document.body.append(shell)
  return shell
}

function link(shell: AppShell, navSelector: string, label: string): HTMLAnchorElement {
  const found = [...shell.querySelectorAll<HTMLAnchorElement>(`${navSelector} a`)]
    .find(a => a.textContent?.trim() === label)
  if (!found) throw new Error(`no link ${label} in ${navSelector}`)
  return found
}

function region(shell: AppShell): HTMLElement {
  return shell.querySelector<HTMLElement>('.ds-app-bar__meta > [role="status"]')!
}

/** The warning badge, or null when the live region is empty. */
function badge(shell: AppShell): HTMLElement | null {
  return region(shell).querySelector<HTMLElement>(':scope > ds-status')
}

function topMe(shell: AppShell): HTMLButtonElement {
  return shell.querySelector<HTMLButtonElement>('.ds-app-bar__actions button')!
}

function bottomMe(shell: AppShell): HTMLButtonElement {
  return shell.querySelector<HTMLButtonElement>('.ds-bottom-nav button')!
}

const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))

describe('app-shell', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    document.documentElement.removeAttribute('data-theme')
  })

  it('renders the app bar, the module tabs and the bottom navigation', () => {
    const shell = mount()
    const brand = shell.querySelector<HTMLAnchorElement>('header.ds-app-bar > a.ds-app-bar__brand')!
    expect(brand.textContent).toBe('Ludinator')
    expect(brand.getAttribute('href')).toBe('/')
    expect(shell.querySelector('nav.ds-app-bar__nav.ds-nav')!.getAttribute('aria-label')).toBe('Modules')
    expect(shell.querySelector('nav.ds-bottom-nav')!.getAttribute('aria-label')).toBe('Navigation principale')
    expect(link(shell, '.ds-nav', 'Crew').getAttribute('href')).toBe('/')
    expect(link(shell, '.ds-nav', 'Fest').getAttribute('href')).toBe('/fest.html')
    expect(link(shell, '.ds-bottom-nav', 'Crew').getAttribute('href')).toBe('/')
    expect(link(shell, '.ds-bottom-nav', 'Fest').getAttribute('href')).toBe('/fest.html')
    expect(bottomMe(shell).textContent?.trim()).toBe('Moi')
    expect(bottomMe(shell).type).toBe('button')
    const topIcon = topMe(shell).querySelector('ds-icon')!
    expect(topIcon.getAttribute('name')).toBe('user-circle')
    expect(topIcon.getAttribute('label')).toBe('Moi')
    expect(topMe(shell).className).toBe('ds-button ds-button--ghost ds-button--icon')
  })

  it('does not box its sticky app bar (ds-app-bar-host) and keeps exactly one status region', () => {
    const shell = mount()
    expect(shell.classList.contains('ds-app-bar-host')).toBe(true)
    expect(shell.querySelectorAll('[role="status"]')).toHaveLength(1)
  })

  it('marks the active module in both navs', () => {
    const shell = mount('/fest.html')
    for (const nav of ['.ds-nav', '.ds-bottom-nav']) {
      expect(link(shell, nav, 'Fest').getAttribute('aria-current')).toBe('page')
      expect(link(shell, nav, 'Crew').hasAttribute('aria-current')).toBe(false)
    }
  })

  it('marks no module on the admin page', () => {
    const shell = mount('/admin.html')
    expect(shell.querySelectorAll('[aria-current]')).toHaveLength(0)
  })

  it('shows the edition label exactly once', () => {
    const shell = mount()
    expect(shell.textContent!.split('Édition 2026')).toHaveLength(2)
  })

  it('renders a permanent, empty status live region before any connection event', () => {
    const shell = mount()
    expect(region(shell)).not.toBeNull()
    expect(region(shell).hidden).toBe(false)
    expect(region(shell).childNodes).toHaveLength(0)
  })

  it('fills the live region with a warning badge while there is a problem, and empties it after', () => {
    const shell = mount()
    const live = region(shell)
    const source = new FakeSource()
    shell.connection = source
    source.emit({ connected: false, queueLength: 2 })
    expect(badge(shell)!.getAttribute('tone')).toBe('warning')
    expect(badge(shell)!.textContent).toBe('Hors ligne — 2 actions en attente')
    expect(badge(shell)!.hasAttribute('hidden')).toBe(false)
    expect(badge(shell)!.querySelectorAll('ds-icon')).toHaveLength(1) // the tone icon only
    source.emit({ connected: true, queueLength: 1 })
    expect(badge(shell)!.textContent).toBe('Synchronisation — 1 action')
    source.emit({ connected: true, queueLength: 0 })
    expect(live.childNodes).toHaveLength(0)
    expect(region(shell)).toBe(live) // the region is never replaced
  })

  it('ignores a replaced source and empties the region when the source is cleared', () => {
    const shell = mount()
    const first = new FakeSource()
    const second = new FakeSource()
    shell.connection = first
    shell.connection = second
    first.emit({ connected: false, queueLength: 3 })
    expect(badge(shell)).toBeNull()
    second.emit({ connected: false, queueLength: 0 })
    expect(badge(shell)!.textContent).toBe('Hors ligne')
    expect(shell.connection).toBe(second)
    shell.connection = null
    expect(region(shell).childNodes).toHaveLength(0)
    second.emit({ connected: false, queueLength: 1 })
    expect(badge(shell)).toBeNull()
  })

  it('subscribes once when the same source is set again', () => {
    const shell = mount()
    let subscriptions = 0
    const source: ConnectionStatusSource = { onConnectionChange: () => { subscriptions++ } }
    shell.connection = source
    shell.connection = source
    expect(subscriptions).toBe(1)
  })

  it('accepts a connection set before it is connected', () => {
    const shell = document.createElement('app-shell')
    shell.themeStore = new MemoryThemeStore()
    const source = new FakeSource()
    shell.connection = source
    document.body.append(shell)
    source.emit({ connected: false, queueLength: 0 })
    expect(badge(shell)!.textContent).toBe('Hors ligne')
  })

  for (const [where, opener] of [['top', topMe], ['bottom', bottomMe]] as const) {
    it(`opens the Moi drawer from the ${where} button and restores focus on close`, async () => {
      const shell = mount()
      const drawer = shell.querySelector('ds-drawer')!
      expect(drawer.getAttribute('heading')).toBe('Moi')
      expect(drawer.body.querySelector('ds-segmented')).not.toBeNull()
      expect(drawer.body.querySelector('.ds-list')).not.toBeNull()
      const button = opener(shell)
      button.focus()
      button.click()
      expect(drawer.querySelector('dialog')!.open).toBe(true)
      ;(drawer.querySelector('dialog .ds-drawer__header button') as HTMLButtonElement).click()
      await flush()
      expect(drawer.querySelector('dialog')!.open).toBe(false)
      expect(document.activeElement).toBe(button)
    })
  }

  it('offers the theme choice and saves it', () => {
    const store = new MemoryThemeStore('normal')
    const shell = mount('/', store)
    const segmented = shell.querySelector<DsSegmented>('ds-drawer ds-segmented')!
    expect(segmented.getAttribute('label')).toBe('Thème')
    expect(segmented.value).toBe('normal')
    const options = [...segmented.querySelectorAll('button')].map(b => [b.value, b.textContent])
    expect(options).toEqual([['auto', 'Auto'], ['normal', 'Normal'], ['contrast', 'Fort contraste']])
    segmented.querySelector<HTMLButtonElement>('button[value="contrast"]')!.click()
    expect(store.load()).toBe('contrast')
    expect(document.documentElement.getAttribute('data-theme')).toBe('contrast')
  })

  it('links to administration and to the Crew planning editor', () => {
    const shell = mount()
    expect(link(shell, 'ds-drawer .ds-list', 'Administration').getAttribute('href')).toBe('/admin.html')
    expect(link(shell, 'ds-drawer .ds-list', 'Modifier le planning Crew').getAttribute('href')).toBe('/update.html')
  })

  it('renders once even when re-attached', () => {
    const shell = mount()
    document.body.append(shell)
    expect(shell.querySelectorAll('header')).toHaveLength(1)
    expect(shell.querySelectorAll('ds-drawer')).toHaveLength(1)
  })

  it('uses no style attribute', () => {
    const shell = mount()
    expect(shell.querySelectorAll('[style]')).toHaveLength(0)
  })

  it('has no axe violations', async () => {
    const shell = mount('/fest.html')
    const source = new FakeSource()
    shell.connection = source
    source.emit({ connected: false, queueLength: 2 })
    const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.violations.map(v => v.id)).toEqual([])
  })
})
