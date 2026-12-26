import { afterEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import './AdminPanel'
import type { AdminPanel } from './AdminPanel'
import type { CurrentUser } from '../../auth/domain/CurrentUser'
import { WsClient } from '../../client/WsClient'

const ADMIN: CurrentUser = { id: 'a-1', name: 'Camille Admin', role: 'admin' }
const STAFF: CurrentUser = { id: 's-1', name: 'Sam Staff', role: 'staff' }

function mount(user: CurrentUser, sendNow = vi.fn().mockResolvedValue({})) {
  const notify = vi.fn()
  const panel = document.createElement('admin-panel') as AdminPanel
  panel.ws = { sendNow }
  panel.notify = notify
  panel.user = user
  // As in admin.html: the panel is the content of the page's <main>.
  const main = document.createElement('main')
  main.className = 'ds-page'
  main.append(panel)
  document.body.append(main)
  return { panel, send: sendNow, notify }
}

function button(root: ParentNode, label: string): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].find(b => b.textContent?.trim() === label && !b.closest('[hidden]'))
  if (!found) throw new Error(`no visible button « ${label} »`)
  return found
}

function visibleButtons(root: ParentNode): string[] {
  return [...root.querySelectorAll('button')].filter(b => !b.closest('[hidden]')).map(b => b.textContent?.trim() ?? '')
}

const CONFIRM_TEXT = 'Toutes les données Crew seront effacées. Les jours du festival, utilisés par Fest, et les liens des comptes seront aussi effacés. Cette action est irréversible.'
const NBSP = '\u00a0'

/** Focusable elements of the panel, in tab order (no positive tabindex is used). */
function tabbables(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]')]
    .filter(e => e.tabIndex >= 0 && !e.closest('[hidden]'))
}

afterEach(() => {
  document.body.replaceChildren()
  localStorage.clear()
})

describe('AdminPanel — accounts section', () => {
  it('places the given accounts view right under the title for an admin', () => {
    const view = document.createElement('admin-accounts')
    const panel = document.createElement('admin-panel') as AdminPanel
    panel.accounts = view
    panel.ws = { sendNow: vi.fn() }
    panel.user = ADMIN
    document.body.append(panel)
    expect(panel.children[0]!.tagName).toBe('H1')
    expect(panel.children[1]).toBe(view)
  })

  it('never shows it to staff', () => {
    const view = document.createElement('admin-accounts')
    const panel = document.createElement('admin-panel') as AdminPanel
    panel.accounts = view
    panel.user = STAFF
    document.body.append(panel)
    expect(panel.contains(view)).toBe(false)
  })
})

describe('AdminPanel — edition section', () => {
  it('places the edition view after the accounts view and before the reset list, for an admin', () => {
    const accounts = document.createElement('admin-accounts')
    const edition = document.createElement('admin-edition')
    const panel = document.createElement('admin-panel') as AdminPanel
    panel.accounts = accounts
    panel.edition = edition
    panel.ws = { sendNow: vi.fn() }
    panel.user = ADMIN
    document.body.append(panel)
    expect([...panel.children].slice(0, 4).map(c => c.tagName)).toEqual(['H1', 'ADMIN-ACCOUNTS', 'ADMIN-EDITION', 'SECTION'])
    expect(panel.children[3]!.querySelector('h2')!.textContent).toBe('Réinitialiser un module')
  })

  it('never shows it to staff', () => {
    const edition = document.createElement('admin-edition')
    const panel = document.createElement('admin-panel') as AdminPanel
    panel.edition = edition
    panel.user = STAFF
    document.body.append(panel)
    expect(panel.contains(edition)).toBe(false)
  })
})

describe('AdminPanel — reset list', () => {
  it('gives the module reset list its own « Réinitialiser un module » heading (h2)', () => {
    const { panel } = mount(ADMIN)
    const heading = panel.querySelector('h2')!
    expect(heading.textContent).toBe('Réinitialiser un module')
    expect(heading.nextElementSibling?.tagName).toBe('UL')
  })
})

describe('AdminPanel — sections', () => {
  it('is a column of named sections', () => {
    const { panel } = mount(ADMIN)
    expect(panel.classList.contains('ds-sections')).toBe(true)
    const sections = [...panel.querySelectorAll(':scope > section.ds-section')]
    expect(sections.map(s => document.getElementById(s.getAttribute('aria-labelledby')!)?.textContent))
      .toEqual(['Réinitialiser un module', 'Données personnelles'])
  })

  it('opens each confirmation in the section of its button, one at a time', () => {
    const { panel } = mount(ADMIN)
    const [reset, data] = [...panel.querySelectorAll('section.ds-section')]
    button(panel, 'Réinitialiser Crew').click()
    expect(reset!.querySelector('.ds-list + .ds-notice-slot > .ds-notice h3')).not.toBeNull()
    button(panel, 'Effacer les noms des participant·es').click()
    expect(reset!.querySelector('.ds-notice')).toBeNull()
    expect(data!.querySelectorAll('.ds-notice')).toHaveLength(1)
  })
})

describe('AdminPanel — staff', () => {
  it('shows the « Réservé aux admins » warning notice and no reset action', () => {
    const { panel } = mount(STAFF)
    const notice = panel.querySelector('section.ds-notice.ds-notice--warning')!
    expect(notice).not.toBeNull()
    const title = document.getElementById(notice.getAttribute('aria-labelledby') ?? '')!
    expect(title.tagName).toBe('H2')
    expect(title.classList.contains('ds-notice__title')).toBe(true)
    expect(title.textContent).toBe('Réservé aux admins')
    expect(notice.querySelector(':scope > ds-icon.ds-notice__icon')?.getAttribute('name')).toBe('warning')
    expect(notice.querySelector('.ds-notice__body')?.textContent?.trim()).not.toBe('')
    expect(visibleButtons(panel)).toEqual([])
  })

  it('keeps the page heading « Administration » (h1) before the notice', () => {
    const { panel } = mount(STAFF)
    const h1 = panel.querySelector('h1')!
    expect(h1.textContent).toBe('Administration')
    const notice = panel.querySelector('section.ds-notice')!
    expect(h1.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('moves focus to the notice title (inserted once the user is known)', () => {
    const { panel } = mount(STAFF)
    const title = panel.querySelector<HTMLElement>('.ds-notice__title')!
    expect(title.tabIndex).toBe(-1)
    expect(document.activeElement).toBe(title)
  })

  it('has no axe violations', async () => {
    mount(STAFF)
    const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.violations.map(v => v.id)).toEqual([])
  })
})

describe('AdminPanel — admin', () => {
  it('renders nothing before the user is known', () => {
    const panel = document.createElement('admin-panel') as AdminPanel
    document.body.append(panel)
    expect(panel.children).toHaveLength(0)
  })

  it('titles the page « Administration » and lists one row per module with a danger reset button', () => {
    const { panel } = mount(ADMIN)
    expect(panel.querySelector('h1')?.textContent).toBe('Administration')
    const rows = [...panel.querySelectorAll('.ds-list')[0]!.querySelectorAll(':scope > li')]
    expect(rows.map(r => r.querySelector('.ds-list__title')?.textContent)).toEqual(['Crew', 'Fest'])
    for (const label of ['Réinitialiser Crew', 'Réinitialiser Fest']) {
      const b = button(panel, label)
      expect(b.type).toBe('button')
      expect(b.className).toBe('ds-button ds-button--danger')
    }
    expect(panel.querySelector('.ds-notice')).toBeNull()
  })

  it('asks for an inline confirmation and sends nothing yet', () => {
    const { panel, send } = mount(ADMIN)
    button(panel, 'Réinitialiser Crew').click()
    expect(panel.textContent).toContain(CONFIRM_TEXT)
    const confirm = button(panel, 'Confirmer la réinitialisation')
    expect(confirm.className).toBe('ds-button ds-button--danger')
    expect(button(panel, 'Annuler').className).toBe('ds-button ds-button--secondary')
    expect(send).not.toHaveBeenCalled()
  })

  it('focuses the confirmation title first (the warning is read), then Tab reaches « Confirmer la réinitialisation »', () => {
    const { panel } = mount(ADMIN)
    button(panel, 'Réinitialiser Crew').click()
    const notice = panel.querySelector<HTMLElement>('section.ds-notice')!
    const title = notice.querySelector<HTMLElement>('.ds-notice__title')!
    expect(notice.getAttribute('aria-labelledby')).toBe(title.id)
    expect(title.tabIndex).toBe(-1)
    expect(document.activeElement).toBe(title)
    // The body (the irreversibility warning) describes the confirmation.
    const describedBy = document.getElementById(notice.getAttribute('aria-describedby') ?? '')
    expect(describedBy?.textContent).toBe(CONFIRM_TEXT)
    // Tab from the title: the first tabbable after it, in document order, is « Confirmer ».
    const order = tabbables(document)
    const next = order.find(e => title.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(next).toBe(button(panel, 'Confirmer la réinitialisation'))
  })

  it('titles the confirmation « Réinitialiser Crew ? » with a non-breaking space before « ? »', () => {
    const { panel } = mount(ADMIN)
    button(panel, 'Réinitialiser Crew').click()
    expect(panel.querySelector('.ds-notice__title')?.textContent).toBe(`Réinitialiser Crew${NBSP}?`)
  })

  it('confirming sends ResetModule { module: "crew" } once, then toasts « Crew réinitialisé »', async () => {
    const { panel, send, notify } = mount(ADMIN)
    const reset = button(panel, 'Réinitialiser Crew')
    reset.click()
    button(panel, 'Confirmer la réinitialisation').click()
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith('admin', 'ResetModule', { module: 'crew' })
    expect(panel.textContent).not.toContain(CONFIRM_TEXT)
    expect(document.activeElement).toBe(reset)
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith('Crew réinitialisé'))
    expect(notify).toHaveBeenCalledTimes(1)
  })

  it('resets Fest with its own module id and wording', async () => {
    const { panel, send, notify } = mount(ADMIN)
    button(panel, 'Réinitialiser Fest').click()
    expect(panel.textContent).toContain('Toutes les données Fest seront effacées. Les noms des participant·es seront aussi effacés. Cette action est irréversible.')
    button(panel, 'Confirmer la réinitialisation').click()
    expect(send).toHaveBeenCalledWith('admin', 'ResetModule', { module: 'fest' })
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith('Fest réinitialisé'))
  })

  it('a failed reset raises an error toast, never a success', async () => {
    const { panel, notify } = mount(ADMIN, vi.fn().mockRejectedValue(new Error('connection-lost')))
    button(panel, 'Réinitialiser Crew').click()
    button(panel, 'Confirmer la réinitialisation').click()
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith('La réinitialisation de Crew a échoué.'))
    expect(notify).not.toHaveBeenCalledWith('Crew réinitialisé')
  })

  it('a reset refused as forbidden raises no toast of its own: the shell\'s « Action refusée » stands', async () => {
    const sendNow = vi.fn().mockRejectedValue(new Error('forbidden'))
    const { panel, notify } = mount(ADMIN, sendNow)
    button(panel, 'Réinitialiser Crew').click()
    button(panel, 'Confirmer la réinitialisation').click()
    await vi.waitFor(() => expect(sendNow).toHaveBeenCalled())
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(notify).not.toHaveBeenCalled()
  })

  it('offline: the reset is not queued and the toast says « Hors ligne : réinitialisation impossible. »', async () => {
    // A real client whose socket never opens: offline from the start.
    class ClosedSocket { readyState = 0; send = vi.fn(); close = vi.fn(); onopen = null; onclose = null; onmessage = null; onerror = null }
    vi.stubGlobal('WebSocket', Object.assign(ClosedSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }))
    try {
      const ws = new WsClient('ws://test/ws', { getToken: async () => 'token' })
      const notify = vi.fn()
      const panel = document.createElement('admin-panel') as AdminPanel
      panel.ws = ws
      panel.notify = notify
      panel.user = ADMIN
      const main = document.createElement('main')
      main.append(panel)
      document.body.append(main)
      button(panel, 'Réinitialiser Crew').click()
      button(panel, 'Confirmer la réinitialisation').click()
      await vi.waitFor(() => expect(notify).toHaveBeenCalledWith('Hors ligne : réinitialisation impossible.'))
      expect(localStorage.getItem('ludinator:queue')).toBeNull()
      expect(notify).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('« Annuler » sends nothing, closes the confirmation and gives focus back to the original button', () => {
    const { panel, send } = mount(ADMIN)
    const reset = button(panel, 'Réinitialiser Fest')
    reset.click()
    button(panel, 'Annuler').click()
    expect(send).not.toHaveBeenCalled()
    expect(panel.textContent).not.toContain('Cette action est irréversible.')
    expect(document.activeElement).toBe(reset)
    expect(visibleButtons(panel)).toEqual(['Réinitialiser Crew', 'Réinitialiser Fest', 'Effacer les noms des participant·es'])
  })

  it('opening a second confirmation replaces the first (one at a time)', () => {
    const { panel } = mount(ADMIN)
    button(panel, 'Réinitialiser Crew').click()
    button(panel, 'Réinitialiser Fest').click()
    expect(panel.querySelectorAll('.ds-notice')).toHaveLength(1)
    expect(panel.textContent).not.toContain(CONFIRM_TEXT)
    expect(panel.textContent).toContain('Toutes les données Fest seront effacées.')
    expect(visibleButtons(panel)).toContain('Réinitialiser Crew')
  })

  it('uses no style attribute and keeps no password in localStorage', () => {
    const { panel } = mount(ADMIN)
    button(panel, 'Réinitialiser Crew').click()
    expect(panel.querySelectorAll('[style]')).toHaveLength(0)
    expect(localStorage.length).toBe(0)
  })

  it('has no axe violations, with the confirmation open', async () => {
    const { panel } = mount(ADMIN)
    button(panel, 'Réinitialiser Crew').click()
    const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.violations.map(v => v.id)).toEqual([])
  })
})

const ERASE = 'Effacer les noms des participant·es'
const ERASE_TEXT = "Tous les noms d'inscrit·es seront effacés. Les inscriptions restent, mais sans nom. Cette action est irréversible."

describe('AdminPanel — personal data', () => {
  it('shows the section after the reset list, with its row, meta and danger button, to admins only', () => {
    const { panel } = mount(ADMIN)
    const headings = [...panel.querySelectorAll('h2')].map(h => h.textContent)
    expect(headings).toEqual(['Réinitialiser un module', 'Données personnelles'])
    const heading = [...panel.querySelectorAll('h2')][1]!
    const row = heading.nextElementSibling!.querySelector('li')!
    expect(row.querySelector('.ds-list__title')?.textContent).toBe(ERASE)
    expect(row.querySelector('.ds-list__meta')?.textContent).toBe('Les inscriptions restent, sans nom.')
    expect(button(row, ERASE).className).toBe('ds-button ds-button--danger')
    const staff = mount(STAFF)
    expect(staff.panel.textContent).not.toContain(ERASE)
  })

  it('opening the confirmation sends nothing, titled with a non-breaking space', () => {
    const { panel, send } = mount(ADMIN)
    button(panel, ERASE).click()
    expect(panel.querySelector('.ds-notice__title')?.textContent).toBe(`Effacer les noms des participant·es${NBSP}?`)
    expect(panel.querySelector('.ds-notice__body')?.textContent).toBe(ERASE_TEXT)
    expect(button(panel, 'Confirmer l\'effacement').className).toBe('ds-button ds-button--danger')
    expect(send).not.toHaveBeenCalled()
  })

  it('confirming sends fest/ErasePersonNames once through sendNow, then toasts « Noms effacés »', async () => {
    const { panel, send, notify } = mount(ADMIN)
    const opener = button(panel, ERASE)
    opener.click()
    button(panel, "Confirmer l'effacement").click()
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith('fest', 'ErasePersonNames', {})
    expect(document.activeElement).toBe(opener)
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith('Noms effacés'))
  })

  it('« Annuler » gives the focus back to the button and sends nothing', () => {
    const { panel, send } = mount(ADMIN)
    const opener = button(panel, ERASE)
    opener.click()
    button(panel, 'Annuler').click()
    expect(send).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(opener)
    expect(panel.querySelector('.ds-notice')).toBeNull()
  })

  it('forbidden raises no toast; another failure says « L\'effacement des noms a échoué. »', async () => {
    const forbidden = mount(ADMIN, vi.fn().mockRejectedValue(new Error('forbidden')))
    button(forbidden.panel, ERASE).click()
    button(forbidden.panel, "Confirmer l'effacement").click()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(forbidden.notify).not.toHaveBeenCalled()
    document.body.replaceChildren()
    const failed = mount(ADMIN, vi.fn().mockRejectedValue(new Error('connection-lost')))
    button(failed.panel, ERASE).click()
    button(failed.panel, "Confirmer l'effacement").click()
    await vi.waitFor(() => expect(failed.notify).toHaveBeenCalledWith("L'effacement des noms a échoué."))
  })

  it('offline: exact message and nothing is queued', async () => {
    class ClosedSocket { readyState = 0; send = vi.fn(); close = vi.fn(); onopen = null; onclose = null; onmessage = null; onerror = null }
    vi.stubGlobal('WebSocket', Object.assign(ClosedSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 }))
    try {
      const ws = new WsClient('ws://test/ws', { getToken: async () => 'token' })
      const notify = vi.fn()
      const panel = document.createElement('admin-panel') as AdminPanel
      panel.ws = ws
      panel.notify = notify
      panel.user = ADMIN
      const main = document.createElement('main')
      main.append(panel)
      document.body.append(main)
      button(panel, ERASE).click()
      button(panel, "Confirmer l'effacement").click()
      await vi.waitFor(() => expect(notify).toHaveBeenCalledWith('Hors ligne : effacement impossible.'))
      const queues = Object.keys(localStorage).filter(k => k.startsWith('ludinator:queue'))
      expect(queues.every(k => (localStorage.getItem(k) ?? '[]') === '[]')).toBe(true)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('has no axe violations, confirmation open', async () => {
    const { panel } = mount(ADMIN)
    button(panel, ERASE).click()
    const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.violations.map(v => v.id)).toEqual([])
  })
})

describe('admin password flow removal (client)', () => {
  it('no source under src/admin mentions the old password flow or localStorage', () => {
    const forbidden = ['admin' + '_password', 'admin' + '_authenticated', 'Admin' + 'Login', 'Setup' + 'Admin', 'Check' + 'AdminSetup', 'local' + 'Storage']
    const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
      entry.isDirectory() ? sources(join(dir, entry.name)) : entry.name.endsWith('.test.ts') ? [] : [join(dir, entry.name)])
    const offenders = sources('src/admin').filter(file => forbidden.some(word => readFileSync(file, 'utf8').includes(word)))
    expect(offenders).toEqual([])
  })
})
