import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import { SYNC_BADGE_DELAY_MS, type AppShell } from './AppShell'
import { WsClient } from '../../../client/WsClient'
import type { ConnectionInfo, ConnectionStatusSource } from '../../ports/ConnectionStatusSource'
import type { OfflineQueue } from '../../ports/OfflineQueue'
import type { ThemePreference } from '../../../design-system/index'
import type { ThemeStore } from '../../../design-system/theme/ThemeStore'
import type { DsSegmented } from '../../../design-system/components/DsSegmented'
import type { CurrentUser } from '../../../auth/domain/CurrentUser'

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

  afterEach(() => {
    vi.useRealTimers()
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

  it('does not box its sticky app bar (ds-app-bar-host) and keeps exactly one status region per role', () => {
    const shell = mount()
    expect(shell.classList.contains('ds-app-bar-host')).toBe(true)
    expect(shell.querySelectorAll('header [role="status"]')).toHaveLength(1) // connection badge
    expect(shell.querySelectorAll('ds-toaster [role="status"]')).toHaveLength(1) // toasts
    expect(shell.querySelectorAll('[role="status"]')).toHaveLength(2)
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
    vi.useFakeTimers()
    source.emit({ connected: true, queueLength: 1 })
    vi.advanceTimersByTime(SYNC_BADGE_DELAY_MS)
    expect(badge(shell)!.textContent).toBe('Synchronisation — 1 action')
    source.emit({ connected: true, queueLength: 0 })
    expect(live.childNodes).toHaveLength(0)
    expect(region(shell)).toBe(live) // the region is never replaced
  })

  describe('connected with a backlog (every online write is queued until its ack)', () => {
    beforeEach(() => { vi.useFakeTimers() })

    it('waits a named delay of one second', () => {
      expect(SYNC_BADGE_DELAY_MS).toBe(1000)
    })

    it('shows nothing for an online send acknowledged within the delay', () => {
      const shell = mount()
      const source = new FakeSource()
      shell.connection = source
      source.emit({ connected: true, queueLength: 1 })
      expect(region(shell).childNodes).toHaveLength(0)
      vi.advanceTimersByTime(SYNC_BADGE_DELAY_MS - 1)
      expect(region(shell).childNodes).toHaveLength(0)
      source.emit({ connected: true, queueLength: 0 })
      vi.advanceTimersByTime(5 * SYNC_BADGE_DELAY_MS)
      expect(region(shell).childNodes).toHaveLength(0)
    })

    it('shows the syncing badge once the backlog has lasted the delay', () => {
      const shell = mount()
      const source = new FakeSource()
      shell.connection = source
      source.emit({ connected: true, queueLength: 3 })
      vi.advanceTimersByTime(SYNC_BADGE_DELAY_MS - 1)
      expect(badge(shell)).toBeNull()
      vi.advanceTimersByTime(1)
      expect(badge(shell)!.textContent).toBe('Synchronisation — 3 actions')
      expect(badge(shell)!.getAttribute('tone')).toBe('warning')
    })

    it('restarts the delay on every new event', () => {
      const shell = mount()
      const source = new FakeSource()
      shell.connection = source
      source.emit({ connected: true, queueLength: 2 })
      vi.advanceTimersByTime(SYNC_BADGE_DELAY_MS - 200)
      source.emit({ connected: true, queueLength: 1 })
      vi.advanceTimersByTime(SYNC_BADGE_DELAY_MS - 1)
      expect(badge(shell)).toBeNull()
      vi.advanceTimersByTime(1)
      expect(badge(shell)!.textContent).toBe('Synchronisation — 1 action')
    })

    it('shows offline immediately and cancels a pending syncing badge', () => {
      const shell = mount()
      const source = new FakeSource()
      shell.connection = source
      source.emit({ connected: true, queueLength: 1 })
      source.emit({ connected: false, queueLength: 1 })
      expect(badge(shell)!.textContent).toBe('Hors ligne — 1 action en attente')
      vi.advanceTimersByTime(5 * SYNC_BADGE_DELAY_MS)
      expect(badge(shell)!.textContent).toBe('Hors ligne — 1 action en attente')
    })

    it('clears immediately and cancels the pending badge when the queue empties', () => {
      const shell = mount()
      const source = new FakeSource()
      shell.connection = source
      source.emit({ connected: true, queueLength: 2 })
      vi.advanceTimersByTime(SYNC_BADGE_DELAY_MS)
      expect(badge(shell)).not.toBeNull()
      source.emit({ connected: true, queueLength: 1 })
      source.emit({ connected: true, queueLength: 0 })
      expect(region(shell).childNodes).toHaveLength(0)
      vi.advanceTimersByTime(5 * SYNC_BADGE_DELAY_MS)
      expect(region(shell).childNodes).toHaveLength(0)
    })

    it('cancels the pending badge when the source is replaced or cleared', () => {
      const shell = mount()
      const first = new FakeSource()
      shell.connection = first
      first.emit({ connected: true, queueLength: 1 })
      shell.connection = new FakeSource()
      vi.advanceTimersByTime(5 * SYNC_BADGE_DELAY_MS)
      expect(region(shell).childNodes).toHaveLength(0)
      const second = new FakeSource()
      shell.connection = second
      second.emit({ connected: true, queueLength: 1 })
      shell.connection = null
      vi.advanceTimersByTime(5 * SYNC_BADGE_DELAY_MS)
      expect(region(shell).childNodes).toHaveLength(0)
      expect(vi.getTimerCount()).toBe(0)
    })

    it('cancels the pending badge when removed from the document', () => {
      const shell = mount()
      const source = new FakeSource()
      shell.connection = source
      source.emit({ connected: true, queueLength: 1 })
      shell.remove()
      expect(vi.getTimerCount()).toBe(0)
      vi.advanceTimersByTime(5 * SYNC_BADGE_DELAY_MS)
      expect(region(shell).childNodes).toHaveLength(0)
    })
  })

  describe('with the real WsClient and a fake WebSocket', () => {
    class FakeWebSocket {
      static readonly OPEN = 1
      static last: FakeWebSocket | null = null
      onopen: (() => void) | null = null
      onclose: (() => void) | null = null
      onerror: (() => void) | null = null
      onmessage: ((msg: { data: string }) => void) | null = null
      readyState = 0
      readonly sent: string[] = []
      constructor(readonly url: string) { FakeWebSocket.last = this }
      send(data: string): void { this.sent.push(data) }
      close(): void {}
      open(): void { this.readyState = FakeWebSocket.OPEN; this.onopen?.() }
      ack(id: string): void { this.onmessage?.({ data: JSON.stringify({ id, ok: true }) }) }
    }

    beforeEach(() => {
      vi.useFakeTimers()
      localStorage.removeItem('ludinator:queue')
      vi.stubGlobal('WebSocket', FakeWebSocket)
    })
    afterEach(() => {
      vi.unstubAllGlobals()
      localStorage.removeItem('ludinator:queue')
    })

    function connectedShell(): { shell: AppShell; ws: FakeWebSocket; client: WsClient; changes: MutationObserver } {
      const shell = mount()
      const client = new WsClient('ws://test/ws')
      shell.connection = client
      const ws = FakeWebSocket.last!
      ws.open()
      const changes = new MutationObserver(() => {})
      changes.observe(region(shell), { childList: true, subtree: true, characterData: true })
      return { shell, ws, client, changes }
    }

    it('the token renewal ahead of expiry never touches the badge (no « Hors ligne » flick)', async () => {
      const shell = mount()
      const client = new WsClient('ws://test/ws', { getToken: async () => 'token' })
      shell.connection = client
      const ws = FakeWebSocket.last!
      ws.open()
      await vi.advanceTimersByTimeAsync(0)
      const authOk = JSON.stringify({ type: 'auth', ok: true, user: { id: 'u', name: 'Léa', role: 'staff' }, expiresIn: 300_000 })
      ws.onmessage?.({ data: authOk })
      const changes = new MutationObserver(() => {})
      changes.observe(region(shell), { childList: true, subtree: true, characterData: true })

      await vi.advanceTimersByTimeAsync(270_000)
      expect(ws.sent.filter(m => JSON.parse(m).type === 'auth')).toHaveLength(2)
      ws.onmessage?.({ data: authOk })
      await vi.advanceTimersByTimeAsync(5 * SYNC_BADGE_DELAY_MS)
      expect(region(shell).childNodes).toHaveLength(0)
      expect(changes.takeRecords()).toHaveLength(0)
    })

    it('keeps the region empty the whole time for an online send followed by its ack', async () => {
      const { shell, ws, client, changes } = connectedShell()
      void client.send('fest', 'RecordEntry', { entryId: 'e-1', adults: 1, children: 0, recordedAt: 0 })
      expect(ws.sent).toHaveLength(1)
      expect(region(shell).childNodes).toHaveLength(0)
      vi.advanceTimersByTime(SYNC_BADGE_DELAY_MS / 4)
      ws.ack(JSON.parse(ws.sent[0]).id)
      vi.advanceTimersByTime(5 * SYNC_BADGE_DELAY_MS)
      expect(region(shell).childNodes).toHaveLength(0)
      expect(changes.takeRecords()).toHaveLength(0) // never touched: nothing announced
    })

    it('shows the syncing badge when the ack is late', () => {
      const { shell, ws, client } = connectedShell()
      void client.send('fest', 'RecordEntry', { entryId: 'e-1', adults: 1, children: 0, recordedAt: 0 })
      vi.advanceTimersByTime(SYNC_BADGE_DELAY_MS)
      expect(badge(shell)!.textContent).toBe('Synchronisation — 1 action')
      ws.ack(JSON.parse(ws.sent[0]).id)
      expect(region(shell).childNodes).toHaveLength(0)
    })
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

  describe('signed-in user', () => {
    const ADMIN: CurrentUser = { id: 'u-admin', name: 'Camille Admin', role: 'admin' }
    const STAFF: CurrentUser = { id: 'u-staff', name: 'Sam Staff', role: 'staff' }

    function meBody(shell: AppShell): HTMLElement {
      return shell.querySelector('ds-drawer')!.body
    }

    function button(scope: ParentNode, label: string): HTMLButtonElement {
      const found = [...scope.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.trim() === label)
      if (!found) throw new Error(`no button ${label}`)
      return found
    }

    it('shows the name as a title and the role label in the Moi drawer', () => {
      const shell = mount()
      shell.user = ADMIN
      expect(meBody(shell).querySelector('.ds-list__title')!.textContent).toBe('Camille Admin')
      expect(meBody(shell).querySelector('.ds-list__meta')!.textContent).toBe('Admin')
      shell.user = STAFF
      expect(meBody(shell).querySelector('.ds-list__title')!.textContent).toBe('Sam Staff')
      expect(meBody(shell).querySelector('.ds-list__meta')!.textContent).toBe('Staff')
    })

    it('links to administration for an admin only', () => {
      const shell = mount()
      shell.user = ADMIN
      expect(link(shell, 'ds-drawer .ds-list', 'Administration').getAttribute('href')).toBe('/admin.html')
      shell.user = STAFF
      expect(shell.querySelector('a[href="/admin.html"]')).toBeNull()
    })

    it('marks the rows that open something', () => {
      const shell = mount()
      shell.user = ADMIN
      expect(link(shell, 'ds-drawer .ds-list', 'Administration').classList.contains('ds-list__item--open')).toBe(true)
      shell.user = STAFF
      expect(meBody(shell).querySelector('.ds-list__item--open')).toBeNull()
    })

    it('no longer links to the Crew planning editor', () => {
      const shell = mount()
      expect(shell.querySelector('a[href="/update.html"]')).toBeNull()
      shell.user = ADMIN
      expect(shell.querySelector('a[href="/update.html"]')).toBeNull()
      expect(shell.textContent).not.toContain('Modifier le planning Crew')
    })

    it('shows neither identity, administration nor sign-out before a user is known', () => {
      const shell = mount()
      shell.user = ADMIN
      shell.user = null
      expect(meBody(shell).querySelector('.ds-list__title')).toBeNull()
      expect(shell.querySelector('a[href="/admin.html"]')).toBeNull()
      expect(meBody(shell).textContent).not.toContain('Se déconnecter')
      expect(meBody(shell).querySelector('ds-segmented')).not.toBeNull()
    })

    it('shows a pending account: name, « Compte en attente », theme, sign-out, no administration', () => {
      const shell = mount()
      shell.pendingAccount = { name: 'Alex Visiteur' }
      const body = meBody(shell)
      expect(body.querySelector('.ds-list__title')!.textContent).toBe('Alex Visiteur')
      expect(body.querySelector('.ds-list__meta')!.textContent).toBe('Compte en attente')
      expect(body.querySelector('ds-segmented')).not.toBeNull()
      expect(button(body, 'Se déconnecter')).toBeTruthy()
      expect(shell.querySelector('a[href="/admin.html"]')).toBeNull()
      expect(body.textContent).not.toContain('Administration')
    })

    it('the pending account sign-out emits logout-requested', () => {
      const shell = mount()
      shell.pendingAccount = { name: 'Alex Visiteur' }
      const heard = vi.fn()
      document.addEventListener('logout-requested', heard)
      try {
        button(meBody(shell), 'Se déconnecter').click()
        expect(heard).toHaveBeenCalledTimes(1)
      } finally {
        document.removeEventListener('logout-requested', heard)
      }
    })

    it('renders a pending account name as text only', () => {
      const shell = mount()
      shell.pendingAccount = { name: '<img src=x onerror=alert(1)>' }
      const body = meBody(shell)
      expect(body.querySelector('img')).toBeNull()
      expect(body.querySelector('.ds-list__title')!.textContent).toBe('<img src=x onerror=alert(1)>')
    })

    it('a user wins over a pending account', () => {
      const shell = mount()
      shell.pendingAccount = { name: 'Alex Visiteur' }
      shell.user = ADMIN
      expect(meBody(shell).querySelector('.ds-list__title')!.textContent).toBe('Camille Admin')
      expect(meBody(shell).textContent).not.toContain('Compte en attente')
    })

    it('accepts a user set before it is connected', () => {
      const shell = document.createElement('app-shell')
      shell.themeStore = new MemoryThemeStore()
      shell.user = ADMIN
      document.body.append(shell)
      expect(meBody(shell).querySelector('.ds-list__title')!.textContent).toBe('Camille Admin')
      expect(shell.user).toBe(ADMIN)
    })

    it('« Se déconnecter » emits a bubbling, composed logout-requested', () => {
      const shell = mount()
      shell.user = STAFF
      const heard = vi.fn()
      document.addEventListener('logout-requested', heard)
      try {
        const logout = button(meBody(shell), 'Se déconnecter')
        expect(logout.type).toBe('button')
        expect(logout.className).toBe('ds-button ds-button--secondary')
        logout.click()
        expect(heard).toHaveBeenCalledTimes(1)
        const event = heard.mock.calls[0]![0] as Event
        expect(event.bubbles).toBe(true)
        expect(event.composed).toBe(true)
      } finally {
        document.removeEventListener('logout-requested', heard)
      }
    })

    it('« Moi » offers « Ajouter une passkey » to a signed-in user; a click asks for it', () => {
      const shell = mount()
      shell.user = STAFF
      const heard = vi.fn()
      document.addEventListener('passkey-requested', heard)
      try {
        const passkey = button(meBody(shell), 'Ajouter une passkey')
        expect(passkey.type).toBe('button')
        expect(passkey.className).toBe('ds-button ds-button--secondary')
        expect(passkey.getAttribute('aria-disabled')).toBeNull()
        passkey.click()
        expect(heard).toHaveBeenCalledTimes(1)
        const event = heard.mock.calls[0]![0] as Event
        expect(event.bubbles).toBe(true)
        expect(event.composed).toBe(true)
        const labels = [...meBody(shell).querySelectorAll('button')].map(b => b.textContent?.trim())
        expect(labels.indexOf('Ajouter une passkey')).toBeLessThan(labels.indexOf('Se déconnecter'))
      } finally {
        document.removeEventListener('passkey-requested', heard)
      }
    })

    it('offline, « Ajouter une passkey » is aria-disabled and does nothing', () => {
      const shell = mount()
      const source = new FakeSource()
      shell.connection = source
      shell.user = STAFF
      const heard = vi.fn()
      document.addEventListener('passkey-requested', heard)
      try {
        source.emit({ connected: false, queueLength: 0 })
        const passkey = button(meBody(shell), 'Ajouter une passkey')
        expect(passkey.getAttribute('aria-disabled')).toBe('true')
        expect(passkey.disabled).toBe(false)
        passkey.click()
        expect(heard).not.toHaveBeenCalled()
        source.emit({ connected: true, queueLength: 0 })
        expect(passkey.getAttribute('aria-disabled')).toBeNull()
        passkey.click()
        expect(heard).toHaveBeenCalledTimes(1)
      } finally {
        document.removeEventListener('passkey-requested', heard)
      }
    })

    it('a pending account (no role) is not offered a passkey', () => {
      const shell = mount()
      shell.pendingAccount = { name: 'Alex Visiteur' }
      expect(meBody(shell).textContent).not.toContain('passkey')
    })

    describe('sign-out with the offline queue', () => {
      class FakeQueue implements OfflineQueue {
        constructor(public pending: unknown[] = []) {}
        discardQueue = vi.fn(() => { this.pending = [] })
        pendingCommands(): ReadonlyArray<unknown> { return this.pending }
      }

      function signedIn(queue: FakeQueue) {
        const shell = mount()
        shell.user = STAFF
        shell.offlineQueue = queue
        const heard = vi.fn()
        shell.addEventListener('logout-requested', heard)
        return { shell, heard }
      }

      const confirmation = (shell: AppShell) => meBody(shell).querySelector<HTMLElement>('section.ds-notice')

      it('an empty queue: its key is removed, then the sign-out goes on at once', () => {
        const queue = new FakeQueue()
        const { shell, heard } = signedIn(queue)
        queue.discardQueue.mockImplementation(() => { expect(heard).not.toHaveBeenCalled() })
        button(meBody(shell), 'Se déconnecter').click()
        expect(queue.discardQueue).toHaveBeenCalledTimes(1)
        expect(heard).toHaveBeenCalledTimes(1)
        expect(confirmation(shell)).toBeNull()
      })

      it('a non-empty queue: a confirmation in « Moi », nothing discarded nor signed out yet', () => {
        const queue = new FakeQueue([{}, {}])
        const { shell, heard } = signedIn(queue)
        button(meBody(shell), 'Se déconnecter').click()
        expect(heard).not.toHaveBeenCalled()
        expect(queue.discardQueue).not.toHaveBeenCalled()
        const notice = confirmation(shell)!
        expect(notice.className).toBe('ds-notice ds-notice--warning')
        const title = notice.querySelector<HTMLElement>('.ds-notice__title')!
        expect(title.textContent).toBe('2 actions pas encore envoyées seront perdues.')
        expect(notice.getAttribute('aria-labelledby')).toBe(title.id)
        expect(document.activeElement).toBe(title)
        const actions = [...notice.querySelectorAll<HTMLButtonElement>('.ds-notice__actions button')]
        expect(actions.map(b => [b.textContent, b.className, b.type])).toEqual([
          ['Se déconnecter quand même', 'ds-button ds-button--danger', 'button'],
          ['Annuler', 'ds-button ds-button--secondary', 'button'],
        ])
        expect([...meBody(shell).querySelectorAll('button')].some(b => b.textContent === 'Se déconnecter')).toBe(false)
        expect(meBody(shell).querySelector('[style]')).toBeNull()
      })

      it('one action: the singular', () => {
        const { shell } = signedIn(new FakeQueue([{}]))
        button(meBody(shell), 'Se déconnecter').click()
        expect(confirmation(shell)!.querySelector('.ds-notice__title')!.textContent).toBe('1 action pas encore envoyée sera perdue.')
      })

      it('« Se déconnecter quand même » discards the queue, then signs out', () => {
        const queue = new FakeQueue([{}, {}])
        const { shell, heard } = signedIn(queue)
        queue.discardQueue.mockImplementation(() => { expect(heard).not.toHaveBeenCalled() })
        button(meBody(shell), 'Se déconnecter').click()
        button(meBody(shell), 'Se déconnecter quand même').click()
        expect(queue.discardQueue).toHaveBeenCalledTimes(1)
        expect(heard).toHaveBeenCalledTimes(1)
      })

      it('« Annuler » keeps the queue and the session, and gives « Se déconnecter » back, focused', () => {
        const queue = new FakeQueue([{}])
        const { shell, heard } = signedIn(queue)
        button(meBody(shell), 'Se déconnecter').click()
        button(meBody(shell), 'Annuler').click()
        expect(queue.discardQueue).not.toHaveBeenCalled()
        expect(heard).not.toHaveBeenCalled()
        expect(confirmation(shell)).toBeNull()
        expect(document.activeElement).toBe(button(meBody(shell), 'Se déconnecter'))
        expect(meBody(shell).querySelector('ds-segmented')).not.toBeNull()
      })

      it('closing « Moi » gives « Se déconnecter » back: the next opening recomputes the count', () => {
        const queue = new FakeQueue([{}, {}])
        const { shell, heard } = signedIn(queue)
        const drawer = shell.querySelector('ds-drawer')!
        shell.querySelector<HTMLButtonElement>('.ds-app-bar__actions button')!.click()
        button(meBody(shell), 'Se déconnecter').click()
        expect(confirmation(shell)).not.toBeNull()
        drawer.close()
        expect(confirmation(shell)).toBeNull()
        expect(meBody(shell).querySelector('ds-segmented')).not.toBeNull()

        queue.pending = [{}]
        shell.querySelector<HTMLButtonElement>('.ds-app-bar__actions button')!.click()
        button(meBody(shell), 'Se déconnecter').click()
        expect(confirmation(shell)!.querySelector('.ds-notice__title')!.textContent).toBe('1 action pas encore envoyée sera perdue.')
        expect(heard).not.toHaveBeenCalled()
      })

      it('the queue emptied while « Moi » was closed: the next « Se déconnecter » signs out at once', () => {
        const queue = new FakeQueue([{}])
        const { shell, heard } = signedIn(queue)
        shell.querySelector<HTMLButtonElement>('.ds-app-bar__actions button')!.click()
        button(meBody(shell), 'Se déconnecter').click()
        shell.querySelector('ds-drawer')!.close()
        queue.pending = []
        shell.querySelector<HTMLButtonElement>('.ds-app-bar__actions button')!.click()
        button(meBody(shell), 'Se déconnecter').click()
        expect(heard).toHaveBeenCalledTimes(1)
        expect(queue.discardQueue).toHaveBeenCalledTimes(1)
      })

      it('the confirmation has no axe violation', async () => {
        const { shell } = signedIn(new FakeQueue([{}, {}]))
        button(meBody(shell), 'Se déconnecter').click()
        const results = await axe.run(confirmation(shell)!)
        expect(results.violations).toEqual([])
      })

      it('the « Accès en attente » sign-out asks the same confirmation, in « Moi »', () => {
        const queue = new FakeQueue([{}])
        const { shell, heard } = signedIn(queue)
        shell.problem = 'no-role'
        button(shell.querySelector('.ds-notice-slot')!, 'Se déconnecter').click()
        expect(heard).not.toHaveBeenCalled()
        expect(shell.querySelector('ds-drawer')!.hasAttribute('open') || shell.querySelector('ds-drawer dialog')?.hasAttribute('open')).toBe(true)
        expect(confirmation(shell)!.querySelector('.ds-notice__title')!.textContent).toBe('1 action pas encore envoyée sera perdue.')
      })
    })
  })

  describe('blocking problem notice', () => {
    function notice(shell: AppShell): HTMLElement | null {
      return shell.querySelector<HTMLElement>('section.ds-notice')
    }

    it('shows the « Accès en attente » warning with a sign-out action for no-role', () => {
      const shell = mount()
      shell.problem = 'no-role'
      const section = notice(shell)!
      expect(section.classList.contains('ds-notice--warning')).toBe(true)
      expect(section.querySelector('ds-icon.ds-notice__icon')!.getAttribute('name')).toBe('warning')
      const title = section.querySelector('h2.ds-notice__title')!
      expect(title.textContent).toBe('Accès en attente')
      expect(section.getAttribute('aria-labelledby')).toBe(title.id)
      expect(title.id).not.toBe('')
      expect(section.querySelector('p.ds-notice__body')!.textContent)
        .toBe("Ton compte n'a pas encore accès à Ludinator. Demande à un·e admin de t'attribuer un rôle.")
      const actions = [...section.querySelectorAll<HTMLButtonElement>('.ds-notice__actions button')]
      expect(actions.map(a => a.textContent)).toEqual(['Réessayer', 'Se déconnecter'])
      expect(actions.every(a => a.type === 'button')).toBe(true)
      const heard = vi.fn()
      shell.addEventListener('logout-requested', heard)
      actions[1]!.click()
      expect(heard).toHaveBeenCalledTimes(1)
    })

    it('reloads the page from the no-role « Réessayer » (an admin may have granted a role meanwhile)', () => {
      const shell = mount()
      const reload = vi.fn()
      shell.reload = reload
      const heard = vi.fn()
      shell.addEventListener('logout-requested', heard)
      shell.problem = 'no-role'
      notice(shell)!.querySelector<HTMLButtonElement>('.ds-notice__actions button')!.click()
      expect(reload).toHaveBeenCalledTimes(1)
      expect(heard).not.toHaveBeenCalled()
    })

    it('shows the « Service d\'identification injoignable » danger notice whose « Réessayer » reloads', () => {
      const shell = mount()
      const reload = vi.fn()
      shell.reload = reload
      shell.problem = 'unreachable'
      const section = notice(shell)!
      expect(section.classList.contains('ds-notice--danger')).toBe(true)
      expect(section.querySelector('ds-icon.ds-notice__icon')!.getAttribute('name')).toBe('close')
      expect(section.querySelector('h2.ds-notice__title')!.textContent).toBe("Service d'identification injoignable")
      expect(section.querySelector('p.ds-notice__body')!.textContent).toBe('Vérifie la connexion puis réessaie.')
      const action = section.querySelector<HTMLButtonElement>('.ds-notice__actions button')!
      expect(action.textContent).toBe('Réessayer')
      action.click()
      expect(reload).toHaveBeenCalledTimes(1)
    })

    it('places the notice in a .ds-notice-slot (design-system gutter)', () => {
      const shell = mount()
      shell.problem = 'no-role'
      expect(notice(shell)!.parentElement!.classList.contains('ds-notice-slot')).toBe(true)
    })

    it('moves focus to the notice title (tabindex -1) when a problem appears', () => {
      const shell = mount()
      shell.problem = 'unreachable'
      let title = notice(shell)!.querySelector<HTMLElement>('h2')!
      expect(title.getAttribute('tabindex')).toBe('-1')
      expect(document.activeElement).toBe(title)
      shell.problem = 'no-role'
      title = notice(shell)!.querySelector<HTMLElement>('h2')!
      expect(document.activeElement).toBe(title)
    })

    it('focuses the title of a problem set before it is connected once it renders', () => {
      const shell = document.createElement('app-shell')
      shell.themeStore = new MemoryThemeStore()
      shell.problem = 'no-role'
      document.body.append(shell)
      expect(document.activeElement).toBe(notice(shell)!.querySelector('h2'))
    })

    it('does not move focus when the problem is cleared', () => {
      const shell = mount()
      shell.problem = 'no-role'
      topMe(shell).focus()
      shell.problem = null
      expect(document.activeElement).toBe(topMe(shell))
    })

    it('replaces the notice when the problem changes and removes it on null', () => {
      const shell = mount()
      shell.problem = 'unreachable'
      shell.problem = 'no-role'
      expect(shell.querySelectorAll('section.ds-notice')).toHaveLength(1)
      expect(shell.problem).toBe('no-role')
      shell.problem = null
      expect(notice(shell)).toBeNull()
    })

    it('accepts a problem set before it is connected', () => {
      const shell = document.createElement('app-shell')
      shell.themeStore = new MemoryThemeStore()
      shell.problem = 'no-role'
      document.body.append(shell)
      expect(notice(shell)!.querySelector('h2')!.textContent).toBe('Accès en attente')
    })
  })

  it('notify can carry an action shown as the toast button', () => {
    const shell = mount()
    const run = vi.fn()
    shell.notify('Lien retiré', { label: 'Annuler', run })
    const button = shell.querySelector<HTMLButtonElement>('ds-toaster .ds-toast button')!
    expect(button.textContent).toContain('Annuler')
    button.click()
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('toast passes full toast options to its single toaster', () => {
    const shell = mount()
    const onAction = vi.fn()
    shell.toast({ message: 'Poste supprimé', actionLabel: 'Annuler', onAction })
    expect(shell.querySelectorAll('ds-toaster')).toHaveLength(1)
    expect(shell.querySelector('ds-toaster .ds-toast__message')!.textContent).toBe('Poste supprimé')
    shell.querySelector<HTMLButtonElement>('ds-toaster .ds-toast button')!.click()
    expect(onAction).toHaveBeenCalledTimes(1)
  })

  it('announces a refused action with a toast', () => {
    const shell = mount()
    shell.notifyRejected()
    const toasters = shell.querySelectorAll('ds-toaster')
    expect(toasters).toHaveLength(1)
    expect(toasters[0]!.querySelector('.ds-toast__message')!.textContent)
      .toBe('Action refusée : tu n\'as pas les droits nécessaires.')
  })

  it('a refused action waits behind an open « Annuler »: replacing it would send the deletion', () => {
    const shell = mount()
    const onClose = vi.fn()
    shell.toast({ message: 'Poste supprimé', actionLabel: 'Annuler', onAction: vi.fn(), onClose })
    shell.notifyRejected()
    const messages = () => [...shell.querySelectorAll('ds-toaster .ds-toast__message')].map(m => m.textContent)
    expect([messages(), onClose.mock.calls]).toEqual([['Poste supprimé'], []])
    shell.querySelector<HTMLButtonElement>('ds-toaster .ds-toast__action')!.click()
    expect(messages()).toEqual(['Action refusée : tu n\'as pas les droits nécessaires.'])
    expect(onClose.mock.calls).toEqual([['action']])
  })

  it('raises a screen message on its single toaster', () => {
    const shell = mount()
    shell.notify('Crew réinitialisé')
    const toasters = shell.querySelectorAll('ds-toaster')
    expect(toasters).toHaveLength(1)
    expect(toasters[0]!.querySelector('.ds-toast__message')!.textContent).toBe('Crew réinitialisé')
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

  it('has no axe violations with a signed-in user and a problem notice', async () => {
    const shell = mount('/fest.html')
    shell.user = { id: 'u-admin', name: 'Camille Admin', role: 'admin' }
    shell.problem = 'no-role'
    shell.notifyRejected()
    const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.violations.map(v => v.id)).toEqual([])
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
