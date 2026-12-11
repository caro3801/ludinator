import { afterEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import './AdminPanel'
import type { AdminPanel } from './AdminPanel'
import type { CurrentUser } from '../../auth/domain/CurrentUser'

const ADMIN: CurrentUser = { id: 'a-1', name: 'Camille Admin', role: 'admin' }
const STAFF: CurrentUser = { id: 's-1', name: 'Sam Staff', role: 'staff' }

function mount(user: CurrentUser, send = vi.fn().mockResolvedValue(undefined)) {
  const notify = vi.fn()
  const panel = document.createElement('admin-panel') as AdminPanel
  panel.ws = { send }
  panel.notify = notify
  panel.user = user
  // As in admin.html: the panel is the content of the page's <main>.
  const main = document.createElement('main')
  main.className = 'ds-page'
  main.append(panel)
  document.body.append(main)
  return { panel, send, notify }
}

function button(root: ParentNode, label: string): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].find(b => b.textContent?.trim() === label && !b.closest('[hidden]'))
  if (!found) throw new Error(`no visible button « ${label} »`)
  return found
}

function visibleButtons(root: ParentNode): string[] {
  return [...root.querySelectorAll('button')].filter(b => !b.closest('[hidden]')).map(b => b.textContent?.trim() ?? '')
}

const CONFIRM_TEXT = 'Toutes les données Crew seront effacées. Cette action est irréversible.'

afterEach(() => {
  document.body.replaceChildren()
  localStorage.clear()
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
    expect(panel.querySelector('h1')).toBeNull()
    expect(visibleButtons(panel)).toEqual([])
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
    const rows = [...panel.querySelectorAll('.ds-list > li')]
    expect(rows.map(r => r.querySelector('.ds-list__title')?.textContent)).toEqual(['Crew', 'Fest'])
    for (const label of ['Réinitialiser Crew', 'Réinitialiser Fest']) {
      const b = button(panel, label)
      expect(b.type).toBe('button')
      expect(b.className).toBe('ds-button ds-button--danger')
    }
    expect(panel.querySelector('.ds-notice')).toBeNull()
  })

  it('asks for an inline confirmation, focused on « Confirmer la réinitialisation », and sends nothing yet', () => {
    const { panel, send } = mount(ADMIN)
    button(panel, 'Réinitialiser Crew').click()
    expect(panel.textContent).toContain(CONFIRM_TEXT)
    const confirm = button(panel, 'Confirmer la réinitialisation')
    expect(confirm.className).toBe('ds-button ds-button--danger')
    expect(button(panel, 'Annuler').className).toBe('ds-button ds-button--secondary')
    expect(document.activeElement).toBe(confirm)
    expect(send).not.toHaveBeenCalled()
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
    expect(panel.textContent).toContain('Toutes les données Fest seront effacées. Cette action est irréversible.')
    button(panel, 'Confirmer la réinitialisation').click()
    expect(send).toHaveBeenCalledWith('admin', 'ResetModule', { module: 'fest' })
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith('Fest réinitialisé'))
  })

  it('a refused or failed reset raises an error toast, never a success', async () => {
    const { panel, notify } = mount(ADMIN, vi.fn().mockRejectedValue(new Error('forbidden')))
    button(panel, 'Réinitialiser Crew').click()
    button(panel, 'Confirmer la réinitialisation').click()
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith('La réinitialisation de Crew a échoué.'))
    expect(notify).not.toHaveBeenCalledWith('Crew réinitialisé')
  })

  it('« Annuler » sends nothing, closes the confirmation and gives focus back to the original button', () => {
    const { panel, send } = mount(ADMIN)
    const reset = button(panel, 'Réinitialiser Fest')
    reset.click()
    button(panel, 'Annuler').click()
    expect(send).not.toHaveBeenCalled()
    expect(panel.textContent).not.toContain('Cette action est irréversible.')
    expect(document.activeElement).toBe(reset)
    expect(visibleButtons(panel)).toEqual(['Réinitialiser Crew', 'Réinitialiser Fest'])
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

describe('admin password flow removal (client)', () => {
  it('no source under src/admin mentions the old password flow or localStorage', () => {
    const forbidden = ['admin' + '_password', 'admin' + '_authenticated', 'Admin' + 'Login', 'Setup' + 'Admin', 'Check' + 'AdminSetup', 'local' + 'Storage']
    const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
      entry.isDirectory() ? sources(join(dir, entry.name)) : entry.name.endsWith('.test.ts') ? [] : [join(dir, entry.name)])
    const offenders = sources('src/admin').filter(file => forbidden.some(word => readFileSync(file, 'utf8').includes(word)))
    expect(offenders).toEqual([])
  })
})
