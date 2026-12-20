import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { startApp } from './bootstrap'
import './adapters/ui/AppShell'
import type { AppShell } from './adapters/ui/AppShell'
import { WsClient, type CommandRejection } from '../client/WsClient'
import { FakeAuthSession } from '../auth/adapters/FakeAuthSession'
import type { AuthStart } from '../auth/ports/AuthSession'
import type { CurrentUser } from '../auth/domain/CurrentUser'
import type { ThemePreference } from '../design-system/index'
import type { ThemeStore } from '../design-system/theme/ThemeStore'

beforeAll(() => {
  const proto = HTMLDialogElement.prototype
  if (!proto.showModal) proto.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  if (!proto.close) proto.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})

const ADMIN: CurrentUser = { id: 'u-admin', name: 'Camille Admin', role: 'admin' }
const STAFF: CurrentUser = { id: 'u-staff', name: 'Sam Staff', role: 'staff' }

class MemoryThemeStore implements ThemeStore {
  load(): ThemePreference { return 'auto' }
  save(): void {}
}

/** Stands in for the page's WsClient: records the getToken it was built with and lets tests fire its callbacks. */
class FakeWs {
  readonly rejected: Array<(r: CommandRejection) => void> = []
  readonly authFailed: Array<(error: string) => void> = []
  readonly connection: Array<(info: { connected: boolean; queueLength: number }) => void> = []
  constructor(readonly getToken: () => Promise<string>, readonly queueKey: string) {}
  onCommandRejected(cb: (r: CommandRejection) => void): void { this.rejected.push(cb) }
  onAuthFailed(cb: (error: string) => void): void { this.authFailed.push(cb) }
  onConnectionChange(cb: (info: { connected: boolean; queueLength: number }) => void): void { this.connection.push(cb) }
  reject(error = 'forbidden'): void { for (const cb of this.rejected) cb({ module: 'crew', action: 'CreatePost', error }) }
  failAuth(error: string): void { for (const cb of this.authFailed) cb(error) }
}

function mountShell(): AppShell {
  const shell = document.createElement('app-shell')
  shell.setAttribute('pathname', '/')
  shell.themeStore = new MemoryThemeStore()
  document.body.append(shell)
  return shell
}

function page(): HTMLElement {
  const main = document.createElement('main')
  main.innerHTML = `
    <section id="admin-only" data-requires-role="admin"></section>
    <section id="staff" data-requires-role="staff"></section>
    <section id="everyone"></section>`
  document.body.append(main)
  return main
}

function ready(user: CurrentUser): { session: FakeAuthSession; start: () => Promise<AuthStart> } {
  const session = new FakeAuthSession(user, 'tok')
  return { session, start: async () => ({ kind: 'ready', session }) }
}

function fakeWsFactory(): { created: FakeWs[]; createWs: (getToken: () => Promise<string>, queueKey: string) => WsClient } {
  const created: FakeWs[] = []
  return {
    created,
    createWs: (getToken, queueKey) => {
      const ws = new FakeWs(getToken, queueKey)
      created.push(ws)
      return ws as unknown as WsClient
    },
  }
}

const hidden = (id: string): boolean => document.getElementById(id)!.hidden === true

describe('startApp', () => {
  beforeEach(() => { document.body.innerHTML = '' })

  describe('ready', () => {
    it('creates the page WsClient with the session token, and returns the user and the client', async () => {
      const shell = mountShell()
      const { start } = ready(STAFF)
      const { created, createWs } = fakeWsFactory()
      const result = await startApp({ start, createWs, shell })
      expect(created).toHaveLength(1)
      expect(await created[0]!.getToken()).toBe('tok')
      expect(result).toEqual({ user: STAFF, ws: created[0], getToken: expect.any(Function) })
      expect(await result!.getToken()).toBe('tok')
    })

    it("keys the offline queue by the signed-in user's id", async () => {
      const { created, createWs } = fakeWsFactory()
      await startApp({ start: ready(STAFF).start, createWs, shell: mountShell() })
      expect(created[0]!.queueKey).toBe('ludinator:queue:u-staff')
    })

    it('gives the shell the user and the connection', async () => {
      const shell = mountShell()
      const { created, createWs } = fakeWsFactory()
      await startApp({ start: ready(ADMIN).start, createWs, shell })
      expect(shell.user).toEqual(ADMIN)
      expect(shell.connection).toBe(created[0])
      expect(shell.problem).toBeNull()
    })

    it('hides admin-only elements from staff and leaves the others visible', async () => {
      const root = page()
      await startApp({ start: ready(STAFF).start, createWs: fakeWsFactory().createWs, shell: mountShell(), root })
      expect(hidden('admin-only')).toBe(true)
      expect(hidden('staff')).toBe(false)
      expect(hidden('everyone')).toBe(false)
    })

    it('shows everything to an admin', async () => {
      const root = page()
      await startApp({ start: ready(ADMIN).start, createWs: fakeWsFactory().createWs, shell: mountShell(), root })
      expect(hidden('admin-only')).toBe(false)
      expect(hidden('staff')).toBe(false)
    })

    it('looks under the whole document by default', async () => {
      page()
      await startApp({ start: ready(STAFF).start, createWs: fakeWsFactory().createWs, shell: mountShell() })
      expect(hidden('admin-only')).toBe(true)
    })

    it('signs out when the shell asks for it', async () => {
      const shell = mountShell()
      const { session, start } = ready(STAFF)
      await startApp({ start, createWs: fakeWsFactory().createWs, shell })
      shell.dispatchEvent(new CustomEvent('logout-requested', { bubbles: true, composed: true }))
      expect(session.logoutCalls).toBe(1)
    })

    it('PASSKEY_REQUESTED calls the session addPasskey', async () => {
      const shell = mountShell()
      const { session, start } = ready(STAFF)
      await startApp({ start, createWs: fakeWsFactory().createWs, shell })
      shell.dispatchEvent(new CustomEvent('passkey-requested', { bubbles: true, composed: true }))
      expect(session.addPasskeyCalls).toBe(1)
    })

    it('announces a command refused by the server', async () => {
      const shell = mountShell()
      const { created, createWs } = fakeWsFactory()
      await startApp({ start: ready(STAFF).start, createWs, shell })
      created[0]!.reject()
      expect(shell.querySelector('ds-toaster .ds-toast__message')!.textContent)
        .toBe("Action refusée : vous n'avez pas les droits nécessaires.")
    })

    it('says nothing about rights for a domain or internal rejection', async () => {
      const shell = mountShell()
      const { created, createWs } = fakeWsFactory()
      await startApp({ start: ready(ADMIN).start, createWs, shell })
      created[0]!.reject('Volunteer already assigned on an overlapping slot')
      created[0]!.reject('internal')
      expect(shell.querySelector('ds-toaster .ds-toast')).toBeNull()
    })

    it('hides forbidden elements added to the page later, and only those', async () => {
      const root = page()
      await startApp({ start: ready(STAFF).start, createWs: fakeWsFactory().createWs, shell: mountShell(), root })
      const late = document.createElement('div')
      late.innerHTML = '<button id="late-admin" data-requires-role="admin"></button><span id="late-any"></span>'
      root.append(late)
      const marked = document.getElementById('everyone')!
      marked.setAttribute('data-requires-role', 'admin')
      await Promise.resolve()
      await new Promise(resolve => setTimeout(resolve, 0))
      expect(hidden('late-admin')).toBe(true)
      expect(hidden('late-any')).toBe(false)
      expect(hidden('everyone')).toBe(true)
    })

    it('a new start replaces the previous watcher (one app per page)', async () => {
      const root = page()
      await startApp({ start: ready(STAFF).start, createWs: fakeWsFactory().createWs, shell: null, root })
      await startApp({ start: ready(ADMIN).start, createWs: fakeWsFactory().createWs, shell: null, root })
      const late = document.createElement('div')
      late.id = 'late-admin'
      late.setAttribute('data-requires-role', 'admin')
      root.append(late)
      await new Promise(resolve => setTimeout(resolve, 0))
      expect(hidden('late-admin')).toBe(false)
    })

    it('catches a failed sign-out and logs only the error name', async () => {
      const shell = mountShell()
      const { session, start } = ready(STAFF)
      const failure = new TypeError('secret detail')
      session.logout = () => Promise.reject(failure)
      const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
      const unhandled = vi.fn()
      process.on('unhandledRejection', unhandled)
      try {
        await startApp({ start, createWs: fakeWsFactory().createWs, shell })
        shell.dispatchEvent(new CustomEvent('logout-requested', { bubbles: true, composed: true }))
        await new Promise(resolve => setTimeout(resolve, 0))
        expect(unhandled).not.toHaveBeenCalled()
        expect(logged).toHaveBeenCalledWith('[auth] logout failed', 'TypeError')
      } finally {
        process.off('unhandledRejection', unhandled)
        logged.mockRestore()
      }
    })

    it('shows « Accès en attente » when the role is removed mid-session, and nothing for other auth errors', async () => {
      const shell = mountShell()
      const { created, createWs } = fakeWsFactory()
      await startApp({ start: ready(STAFF).start, createWs, shell })
      created[0]!.failAuth('invalid-token')
      expect(shell.problem).toBeNull()
      created[0]!.failAuth('no-role')
      expect(shell.problem).toBe('no-role')
    })

    it('hides the page content when the role is removed mid-session, not on other auth errors', async () => {
      const shell = mountShell()
      const root = page()
      const { created, createWs } = fakeWsFactory()
      await startApp({ start: ready(ADMIN).start, createWs, shell, root })
      created[0]!.failAuth('invalid-token')
      expect(hidden('everyone')).toBe(false)
      created[0]!.failAuth('no-role')
      expect(hidden('everyone')).toBe(true)
      expect(hidden('admin-only')).toBe(true)
    })

    it('uses the <app-shell> of the page by default', async () => {
      const shell = mountShell()
      await startApp({ start: ready(ADMIN).start, createWs: fakeWsFactory().createWs })
      expect(shell.user).toEqual(ADMIN)
    })

    it('still starts and hides by role on a page without a shell', async () => {
      const root = page()
      const { created, createWs } = fakeWsFactory()
      const result = await startApp({ start: ready(STAFF).start, createWs, shell: null, root })
      expect(result).toEqual({ user: STAFF, ws: created[0], getToken: expect.any(Function) })
      expect(await result!.getToken()).toBe('tok')
      expect(hidden('admin-only')).toBe(true)
    })

    describe('default WsClient', () => {
      class FakeWebSocket {
        static readonly OPEN = 1
        static urls: string[] = []
        readyState = 0
        onopen = null; onclose = null; onerror = null; onmessage = null
        constructor(url: string) { FakeWebSocket.urls.push(url) }
        send(): void {}
        close(): void {}
      }
      beforeEach(() => { FakeWebSocket.urls = []; vi.stubGlobal('WebSocket', FakeWebSocket) })
      afterEach(() => { vi.unstubAllGlobals() })

      it('connects a WsClient to the page host /ws, like the pages do', async () => {
        const result = await startApp({ start: ready(STAFF).start, shell: null })
        expect(result!.ws).toBeInstanceOf(WsClient)
        expect(FakeWebSocket.urls).toEqual([`ws://${location.host}/ws`])
      })

      it('the default WsClient uses the per-user queue key and drops the legacy queue', async () => {
        localStorage.setItem('ludinator:queue', '[]')
        await startApp({ start: ready(STAFF).start, shell: null })
        expect(localStorage.getItem('ludinator:queue')).toBeNull()
      })

      it("at sign-in, another account's empty queue is removed; its unsent actions are kept", async () => {
        localStorage.setItem('ludinator:queue:u-other', '[]')
        localStorage.setItem('ludinator:queue:u-third', JSON.stringify([{ id: 'c1', module: 'fest', action: 'X', payload: {}, timestamp: 0, retries: 0 }]))
        await startApp({ start: ready(STAFF).start, shell: null })
        expect(localStorage.getItem('ludinator:queue:u-other')).toBeNull()
        expect(localStorage.getItem('ludinator:queue:u-third')).not.toBeNull()
        localStorage.clear()
      })

      it('« Se déconnecter » with an empty queue removes its key, then signs out', async () => {
        const shell = mountShell()
        const { session, start } = ready(STAFF)
        await startApp({ start, shell })
        localStorage.setItem('ludinator:queue:u-staff', '[]')
        ;[...shell.querySelector('ds-drawer')!.body.querySelectorAll('button')].find(b => b.textContent === 'Se déconnecter')!.click()
        expect(localStorage.getItem('ludinator:queue:u-staff')).toBeNull()
        expect(session.logoutCalls).toBe(1)
      })

      it('« Se déconnecter » with unsent actions asks first; « Se déconnecter quand même » removes the queue, then signs out', async () => {
        const shell = mountShell()
        const { session, start } = ready(STAFF)
        const result = await startApp({ start, shell })
        result!.ws.send('fest', 'RegisterToActivity', { personName: 'Noé' }).catch(() => {})
        result!.ws.send('fest', 'RegisterToActivity', { personName: 'Léa' }).catch(() => {})
        const body = shell.querySelector('ds-drawer')!.body
        const byText = (text: string) => [...body.querySelectorAll('button')].find(b => b.textContent === text)!
        byText('Se déconnecter').click()
        expect(session.logoutCalls).toBe(0)
        expect(body.querySelector('.ds-notice__title')!.textContent).toBe('2 actions pas encore envoyées seront perdues.')
        byText('Se déconnecter quand même').click()
        expect(localStorage.getItem('ludinator:queue:u-staff')).toBeNull()
        expect(session.logoutCalls).toBe(1)
      })
    })
  })

  describe('no-role', () => {
    it('shows « Accès en attente », creates no client, returns null and signs out on request', async () => {
      const shell = mountShell()
      const logout = vi.fn(async () => {})
      const { created, createWs } = fakeWsFactory()
      const root = page()
      const result = await startApp({ start: async () => ({ kind: 'no-role', id: 'u-visitor', name: 'Visiteur', logout }), createWs, shell, root })
      expect(result).toBeNull()
      expect(shell.problem).toBe('no-role')
      expect(shell.user).toBeNull()
      expect(shell.pendingAccount).toEqual({ name: 'Visiteur' })
      expect(created).toHaveLength(0)
      shell.querySelector<HTMLButtonElement>('section.ds-notice .ds-notice__actions button:last-child')!.click()
      expect(logout).toHaveBeenCalledTimes(1)
    })

    describe("sign-out applies the queue rule to that account's queue", () => {
      const KEY = 'ludinator:queue:u-visitor'
      const entry = (id: string) => ({ id, module: 'fest', action: 'RegisterToActivity', payload: {}, timestamp: 0, retries: 0 })
      afterEach(() => { localStorage.clear() })

      async function noRole() {
        const shell = mountShell()
        const logout = vi.fn(async () => {})
        await startApp({ start: async () => ({ kind: 'no-role', id: 'u-visitor', name: 'Visiteur', logout }), shell })
        const noticeLogout = () => shell.querySelector<HTMLButtonElement>('section.ds-notice .ds-notice__actions button:last-child')!
        const body = shell.querySelector('ds-drawer')!.body
        const byText = (text: string) => [...body.querySelectorAll('button')].find(b => b.textContent === text)!
        return { shell, logout, noticeLogout, body, byText }
      }

      it('an empty queue: its key is removed, then the sign-out goes on', async () => {
        localStorage.setItem(KEY, '[]')
        const { logout, noticeLogout } = await noRole()
        noticeLogout().click()
        expect(localStorage.getItem(KEY)).toBeNull()
        expect(logout).toHaveBeenCalledTimes(1)
      })

      it('unsent actions: the same confirmation in « Moi »; « Se déconnecter quand même » removes the queue, then signs out', async () => {
        localStorage.setItem(KEY, JSON.stringify([entry('c1'), entry('c2')]))
        const { logout, noticeLogout, body, byText } = await noRole()
        noticeLogout().click()
        expect(logout).not.toHaveBeenCalled()
        expect(body.querySelector('.ds-notice__title')!.textContent).toBe('2 actions pas encore envoyées seront perdues.')
        expect(localStorage.getItem(KEY)).not.toBeNull()
        byText('Se déconnecter quand même').click()
        expect(localStorage.getItem(KEY)).toBeNull()
        expect(logout).toHaveBeenCalledTimes(1)
      })

      it("only that account's queue counts: another account's unsent actions are kept and ask nothing", async () => {
        localStorage.setItem('ludinator:queue:u-other', JSON.stringify([entry('x')]))
        const { logout, byText } = await noRole()
        byText('Se déconnecter').click()
        expect(logout).toHaveBeenCalledTimes(1)
        expect(localStorage.getItem('ludinator:queue:u-other')).not.toBeNull()
      })
    })

    it('catches a failed sign-out from the notice too', async () => {
      const shell = mountShell()
      const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
      const unhandled = vi.fn()
      process.on('unhandledRejection', unhandled)
      try {
        await startApp({ start: async () => ({ kind: 'no-role', id: 'u-visitor', name: 'Visiteur', logout: () => Promise.reject(new Error('x')) }), shell })
        shell.querySelector<HTMLButtonElement>('section.ds-notice .ds-notice__actions button:last-child')!.click()
        await new Promise(resolve => setTimeout(resolve, 0))
        expect(unhandled).not.toHaveBeenCalled()
        expect(logged).toHaveBeenCalledWith('[auth] logout failed', 'Error')
      } finally {
        process.off('unhandledRejection', unhandled)
        logged.mockRestore()
      }
    })
  })

  describe('page content when the app cannot start', () => {
    /** Like index.html / fest.html: the shell first, then the page content (Bootstrap container, fixed card). */
    function fullPage(): { shell: AppShell; content: HTMLElement[] } {
      const shell = mountShell()
      const container = document.createElement('div')
      container.className = 'container'
      container.innerHTML = '<section id="creation" data-requires-role="admin"></section><section id="list"></section>'
      const fixed = document.createElement('div')
      fixed.id = 'fixed-card'
      document.body.append(container, fixed)
      return { shell, content: [container, fixed] }
    }

    for (const start of [
      async (): Promise<AuthStart> => ({ kind: 'no-role', id: 'u-visitor', name: 'Visiteur', logout: async () => {} }),
      async (): Promise<AuthStart> => ({ kind: 'unreachable' }),
    ]) {
      it(`hides everything but the shell, whose notice stays visible (${start.toString().includes('no-role') ? 'no-role' : 'unreachable'})`, async () => {
        const { shell, content } = fullPage()
        expect(await startApp({ start, shell })).toBeNull()
        for (const element of content) expect(element.hidden).toBe(true)
        expect(shell.hidden).toBe(false)
        const notice = shell.querySelector<HTMLElement>('section.ds-notice')!
        expect(notice).not.toBeNull()
        expect(notice.closest('[hidden]')).toBeNull()
      })
    }

    it('with an explicit root, hides the children of that root only', async () => {
      const shell = mountShell()
      const root = page()
      const outside = document.createElement('aside')
      document.body.append(outside)
      await startApp({ start: async () => ({ kind: 'unreachable' }), shell, root })
      for (const child of root.children) expect((child as HTMLElement).hidden).toBe(true)
      expect(outside.hidden).toBe(false)
      expect(shell.hidden).toBe(false)
    })

    it('a started app hides nothing but the forbidden elements', async () => {
      const { shell, content } = fullPage()
      const { createWs } = fakeWsFactory()
      await startApp({ start: ready(STAFF).start, createWs, shell })
      for (const element of content) expect(element.hidden).toBe(false)
      expect(hidden('creation')).toBe(true)
      expect(hidden('list')).toBe(false)
    })
  })

  describe('unreachable', () => {
    it('shows « Service d\'identification injoignable », creates no client and returns null', async () => {
      const shell = mountShell()
      const { created, createWs } = fakeWsFactory()
      const result = await startApp({ start: async () => ({ kind: 'unreachable' }), createWs, shell })
      expect(result).toBeNull()
      expect(shell.problem).toBe('unreachable')
      expect(created).toHaveLength(0)
    })
  })
})
