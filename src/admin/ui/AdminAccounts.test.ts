import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'
import axe from 'axe-core'
import './AdminAccounts'
import type { AdminAccounts } from './AdminAccounts'
import { AccountsApiError, type Account, type AccountsApi } from '../ports/AccountsApi'

const LEA: Account = { id: 'kc-1', name: 'Léa Martin', username: 'lea', role: null }
const SAM: Account = { id: 'kc-2', name: 'Sam Staff', username: 'sam', role: 'staff' }
const CREATE = 'Créer « Léa Martin »'

const flush = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0))

interface Setup {
  accounts?: Account[]
  volunteers?: { id: string; name: string }[]
  accountLinks?: { accountId: string; volunteerId: string }[]
  list?: Mock<AccountsApi['list']>
  grantStaff?: Mock<AccountsApi['grantStaff']>
  send?: Mock<(module: string, action: string, payload?: unknown) => Promise<unknown>>
}

async function mount(setup: Setup = {}) {
  const list = setup.list ?? vi.fn<AccountsApi['list']>().mockResolvedValue(setup.accounts ?? [LEA])
  const grantStaff = setup.grantStaff ?? vi.fn<AccountsApi['grantStaff']>().mockResolvedValue(undefined)
  const send = setup.send ?? vi.fn<(module: string, action: string, payload?: unknown) => Promise<unknown>>().mockResolvedValue({})
  const notify = vi.fn()
  const view = document.createElement('admin-accounts') as AdminAccounts
  view.api = { list, grantStaff } satisfies AccountsApi
  view.ws = { send }
  view.crew = { volunteers: setup.volunteers ?? [], accountLinks: setup.accountLinks ?? [] }
  view.notify = notify
  const main = document.createElement('main')
  main.append(view)
  document.body.append(main)
  await flush()
  return { view, list, grantStaff, send, notify }
}

function button(root: ParentNode, label: string): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].find(b => b.textContent?.trim() === label)
  if (!found) throw new Error(`no button « ${label} »`)
  return found
}

function select(view: HTMLElement, label: string): HTMLSelectElement {
  const found = [...view.querySelectorAll('select')].find(s => s.labels?.[0]?.textContent === label)
  if (!found) throw new Error(`no select « ${label} »`)
  return found
}

function optionLabels(s: HTMLSelectElement): string[] {
  return [...s.options].map(o => o.textContent ?? '')
}

function selectedLabel(s: HTMLSelectElement): string {
  return s.selectedOptions[0]!.textContent ?? ''
}

afterEach(() => { document.body.replaceChildren() })

describe('AdminAccounts — pending accounts', () => {
  it('lists accounts without a role with name, username and a volunteer select', async () => {
    const { view } = await mount({ accounts: [LEA, SAM] })
    const [pending, accounts] = [...view.querySelectorAll('h2')]
    expect(pending!.textContent).toBe('Comptes en attente')
    expect(accounts!.textContent).toBe('Comptes')
    const row = view.querySelector('section ul.ds-list li')!
    expect(row.querySelector('.ds-list__title')!.textContent).toBe('Léa Martin')
    expect(row.querySelector('.ds-list__meta')!.textContent).toBe('lea')
    expect(select(view, 'Bénévole pour Léa Martin')).toBeTruthy()
    expect(view.textContent).not.toContain('Aucun compte en attente.')
  })

  it('says so when nothing is pending', async () => {
    const { view } = await mount({ accounts: [SAM] })
    expect(view.textContent).toContain('Aucun compte en attente.')
  })

  it('preselects the single unlinked homonym, grants staff, then links, in that order', async () => {
    const order: string[] = []
    const grantStaff = vi.fn(async () => { order.push('grant') })
    const send = vi.fn(async () => { order.push('send') })
    const { view, list, notify } = await mount({
      grantStaff, send,
      volunteers: [{ id: 'v1', name: 'lea  martin' }, { id: 'v2', name: 'Zoé' }],
    })
    const s = select(view, 'Bénévole pour Léa Martin')
    expect(optionLabels(s)).toEqual([CREATE, 'lea  martin', 'Zoé'])
    expect(s.value).toBe('v1')
    button(view, "Donner l'accès staff").click()
    await flush()
    expect(grantStaff).toHaveBeenCalledWith('kc-1')
    expect(send).toHaveBeenCalledWith('crew', 'LinkAccount', { accountId: 'kc-1', accountName: 'Léa Martin', volunteerId: 'v1' })
    expect(order).toEqual(['grant', 'send'])
    expect(notify).toHaveBeenCalledWith('Accès staff donné à Léa Martin')
    expect(list).toHaveBeenCalledTimes(2)
  })

  it('selects « Créer » without homonym and sends no volunteerId', async () => {
    const { view, send } = await mount({ volunteers: [{ id: 'v9', name: 'Autre' }] })
    const s = select(view, 'Bénévole pour Léa Martin')
    expect(selectedLabel(s)).toBe(CREATE)
    button(view, "Donner l'accès staff").click()
    await flush()
    expect(send).toHaveBeenCalledWith('crew', 'LinkAccount', { accountId: 'kc-1', accountName: 'Léa Martin' })
  })

  it('selects « Créer » when two volunteers share the name', async () => {
    const { view } = await mount({ volunteers: [{ id: 'v1', name: 'Léa Martin' }, { id: 'v2', name: 'LEA MARTIN' }] })
    expect(select(view, 'Bénévole pour Léa Martin').value).toBe('')
  })

  it('does not offer an already linked volunteer', async () => {
    const { view } = await mount({
      volunteers: [{ id: 'v1', name: 'Léa Martin' }, { id: 'v2', name: 'Bob' }],
      accountLinks: [{ accountId: 'kc-x', volunteerId: 'v1' }],
    })
    const s = select(view, 'Bénévole pour Léa Martin')
    expect(optionLabels(s)).toEqual([CREATE, 'Bob'])
    expect(s.value).toBe('')
  })

  it('sends the volunteer the admin picked', async () => {
    const { view, send } = await mount({ volunteers: [{ id: 'v2', name: 'Bob' }] })
    const s = select(view, 'Bénévole pour Léa Martin')
    s.value = 'v2'
    s.dispatchEvent(new Event('change', { bubbles: true }))
    button(view, "Donner l'accès staff").click()
    await flush()
    expect(send).toHaveBeenCalledWith('crew', 'LinkAccount', { accountId: 'kc-1', accountName: 'Léa Martin', volunteerId: 'v2' })
  })

  it('announces a failed grant and sends nothing', async () => {
    const { view, send, notify, list } = await mount({ grantStaff: vi.fn().mockRejectedValue(new AccountsApiError(502)) })
    button(view, "Donner l'accès staff").click()
    await flush()
    expect(notify).toHaveBeenCalledWith('Impossible de donner l\'accès à Léa Martin.')
    expect(send).not.toHaveBeenCalled()
    expect(list).toHaveBeenCalledTimes(1)
  })

  it('announces a failed link after a successful grant', async () => {
    const { view, notify, list } = await mount({ send: vi.fn().mockRejectedValue(new Error('x')) })
    button(view, "Donner l'accès staff").click()
    await flush()
    expect(notify).toHaveBeenCalledWith('Accès donné, mais le lien au bénévole a échoué.')
    expect(list).toHaveBeenCalledTimes(2)
  })

  it('after a successful grant, a link refused for a too-long name says why', async () => {
    const refusal = 'Nom trop long (100 caractères maximum).'
    const { view, notify } = await mount({ send: vi.fn().mockRejectedValue(new Error(refusal)) })
    button(view, "Donner l'accès staff").click()
    await flush()
    expect(notify).toHaveBeenCalledWith(`Accès donné, mais le lien au bénévole a échoué. ${refusal}`)
  })

  it('after a successful grant, a link refused for a homonym says to pick the volunteer with « Relier… »', async () => {
    const refusal = 'Un bénévole avec le nom "Léa Martin" existe déjà.'
    const { view, notify } = await mount({ volunteers: [{ id: 'v9', name: 'lea  MARTIN' }], send: vi.fn().mockRejectedValue(new Error(refusal)) })
    button(view, "Donner l'accès staff").click()
    await flush()
    expect(notify).toHaveBeenCalledWith(
      'Accès donné, mais le lien au bénévole a échoué. Un bénévole avec le nom "Léa Martin" existe déjà : choisis-le dans la liste avec « Relier… ».')
  })

  it('a homonym already linked to another account is not in the list: the message says so instead of « choisis-le »', async () => {
    const refusal = 'Un bénévole avec le nom "Léa Martin" existe déjà.'
    const { view, notify } = await mount({
      volunteers: [{ id: 'v9', name: 'Léa Martin' }], accountLinks: [{ accountId: 'kc-other', volunteerId: 'v9' }],
      send: vi.fn().mockRejectedValue(new Error(refusal)),
    })
    button(view, "Donner l'accès staff").click()
    await flush()
    expect(notify).toHaveBeenCalledWith(
      'Accès donné, mais le lien au bénévole a échoué. Un bénévole avec le nom "Léa Martin" existe déjà, relié à un autre compte.')
  })

  it('disables the button while sending and ignores a second click', async () => {
    let release!: () => void
    const grantStaff = vi.fn(() => new Promise<void>(resolve => { release = resolve }))
    const { view } = await mount({ grantStaff })
    const grant = button(view, "Donner l'accès staff")
    grant.click()
    expect(grant.getAttribute('aria-disabled')).toBe('true')
    grant.click()
    expect(grantStaff).toHaveBeenCalledTimes(1)
    release()
    await flush()
    expect(grantStaff).toHaveBeenCalledTimes(1)
  })

  it('moves focus to the next pending row after validation, or to the heading when none is left', async () => {
    const second: Account = { id: 'kc-3', name: 'Noa Roy', username: 'noa', role: null }
    const list = vi.fn()
      .mockResolvedValueOnce([LEA, second])
      .mockResolvedValueOnce([second])
      .mockResolvedValueOnce([])
    const { view } = await mount({ list })
    button(view, "Donner l'accès staff").click()
    await flush()
    expect(document.activeElement).toBe(select(view, 'Bénévole pour Noa Roy'))
    button(view, "Donner l'accès staff").click()
    await flush()
    expect(document.activeElement).toBe(view.querySelector('h2'))
  })

  it('sends what is displayed when the chosen volunteer got linked elsewhere meanwhile', async () => {
    const { view, send } = await mount({ volunteers: [{ id: 'v2', name: 'Bob' }] })
    const s = select(view, 'Bénévole pour Léa Martin')
    s.value = 'v2'
    s.dispatchEvent(new Event('change', { bubbles: true }))
    view.crew = { volunteers: [{ id: 'v2', name: 'Bob' }], accountLinks: [{ accountId: 'kc-x', volunteerId: 'v2' }] }
    expect(select(view, 'Bénévole pour Léa Martin').value).toBe('')
    button(view, "Donner l'accès staff").click()
    await flush()
    expect(send).toHaveBeenCalledWith('crew', 'LinkAccount', { accountId: 'kc-1', accountName: 'Léa Martin' })
  })

  it('moves focus to the error notice when the reload after a grant fails', async () => {
    const list = vi.fn<AccountsApi['list']>().mockResolvedValueOnce([LEA]).mockRejectedValueOnce(new AccountsApiError(502))
    const { view } = await mount({ list })
    button(view, "Donner l'accès staff").click()
    await flush()
    const title = view.querySelector('.ds-notice--danger .ds-notice__title')!
    expect(document.activeElement).toBe(title)
  })

  it('escapes names (no markup injected)', async () => {
    const evil: Account = { id: 'kc-9', name: '<img src=x onerror=alert(1)>', username: 'x', role: null }
    const { view } = await mount({ accounts: [evil] })
    expect(view.querySelector('img')).toBeNull()
    expect(view.textContent).toContain('<img src=x onerror=alert(1)>')
  })
})

describe('AdminAccounts — layout', () => {
  it('spaces its two sections like the page', async () => {
    const { view } = await mount({ accounts: [LEA, SAM] })
    expect(view.classList.contains('ds-sections')).toBe(true)
    const sections = [...view.querySelectorAll('section')]
    expect(sections).toHaveLength(2)
    expect(sections.every(s => s.classList.contains('ds-section'))).toBe(true)
  })
})

describe('AdminAccounts — accounts', () => {
  const crewLinked = {
    volunteers: [{ id: 'v1', name: 'Sam Volontaire' }, { id: 'v2', name: 'Libre' }],
    accountLinks: [{ accountId: 'kc-2', volunteerId: 'v1' }],
  }

  it('shows name, role status and « Non relié »', async () => {
    const { view } = await mount({ accounts: [SAM] })
    const row = view.querySelectorAll('section')[1]!.querySelector('li')!
    expect(row.querySelector('.ds-list__title')!.textContent).toBe('Sam Staff')
    expect(row.querySelector('ds-status')!.textContent).toContain('Staff')
    expect(row.textContent).toContain('Non relié')
    expect(button(row, 'Relier…')).toBeTruthy()
  })

  it('shows the linked volunteer and re-renders when crew changes', async () => {
    const { view } = await mount({ accounts: [SAM] })
    expect(view.textContent).toContain('Non relié')
    view.crew = crewLinked
    expect(view.textContent).toContain('Relié à Sam Volontaire')
    expect(view.textContent).not.toContain('Non relié')
  })

  it('« Délier » sends UnlinkAccount; the toast action « Annuler » relinks the previous volunteer', async () => {
    const { view, send, notify } = await mount({ accounts: [SAM], ...crewLinked })
    button(view, 'Délier').click()
    await flush()
    expect(send).toHaveBeenCalledWith('crew', 'UnlinkAccount', { accountId: 'kc-2' })
    expect(notify).toHaveBeenCalledWith('Lien retiré', expect.objectContaining({ label: 'Annuler' }))
    const action = notify.mock.calls[0]![1] as { run: () => void }
    action.run()
    await flush()
    expect(send).toHaveBeenLastCalledWith('crew', 'LinkAccount', { accountId: 'kc-2', accountName: 'Sam Staff', volunteerId: 'v1' })
  })

  it('« Relier… » opens the select in place; « Confirmer » links, « Annuler » closes', async () => {
    const { view, send } = await mount({ accounts: [SAM], ...crewLinked })
    const relier = button(view, 'Relier…')
    relier.click()
    const s = select(view, 'Bénévole pour Sam Staff')
    expect(optionLabels(s)).toEqual(['Créer « Sam Staff »', 'Libre', 'Sam Volontaire'])
    s.value = 'v2'
    s.dispatchEvent(new Event('change', { bubbles: true }))
    button(view, 'Confirmer').click()
    await flush()
    expect(send).toHaveBeenCalledWith('crew', 'LinkAccount', { accountId: 'kc-2', accountName: 'Sam Staff', volunteerId: 'v2' })
    expect(view.querySelector('select')).toBeNull()

    button(view, 'Relier…').click()
    button(view, 'Annuler').click()
    expect(view.querySelector('select')).toBeNull()
  })

  it('« Relier… » on a linked account offers and pre-selects its current volunteer, in alphabetical order', async () => {
    const { view } = await mount({ accounts: [SAM], ...crewLinked })
    button(view, 'Relier…').click()
    const s = select(view, 'Bénévole pour Sam Staff')
    expect(optionLabels(s)).toEqual(['Créer « Sam Staff »', 'Libre', 'Sam Volontaire'])
    expect(selectedLabel(s)).toBe('Sam Volontaire')
  })

  it('« Confirmer » on the unchanged current volunteer sends nothing and closes the editor', async () => {
    const { view, send } = await mount({ accounts: [SAM], ...crewLinked })
    button(view, 'Relier…').click()
    button(view, 'Confirmer').click()
    await flush()
    expect(send).not.toHaveBeenCalled()
    expect(view.querySelector('select')).toBeNull()
    expect(view.textContent).toContain('Relié à Sam Volontaire')
  })

  it('choosing another unlinked volunteer on a linked account sends LinkAccount with accountName', async () => {
    const { view, send } = await mount({ accounts: [SAM], ...crewLinked })
    button(view, 'Relier…').click()
    const s = select(view, 'Bénévole pour Sam Staff')
    s.value = 'v2'
    s.dispatchEvent(new Event('change', { bubbles: true }))
    button(view, 'Confirmer').click()
    await flush()
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith('crew', 'LinkAccount', { accountId: 'kc-2', accountName: 'Sam Staff', volunteerId: 'v2' })
  })

  it('keeps the open « Relier… » editor and its choice when crew changes', async () => {
    const { view } = await mount({ accounts: [SAM], ...crewLinked })
    button(view, 'Relier…').click()
    const s = select(view, 'Bénévole pour Sam Staff')
    s.value = 'v2'
    s.dispatchEvent(new Event('change', { bubbles: true }))
    view.crew = { ...crewLinked, volunteers: [...crewLinked.volunteers, { id: 'v3', name: 'Nouveau' }] }
    expect(select(view, 'Bénévole pour Sam Staff').value).toBe('v2')
  })

  it('sends what is displayed in the « Relier… » editor when the choice is no longer offered', async () => {
    const unlinked = { volunteers: crewLinked.volunteers, accountLinks: [] }
    const { view, send } = await mount({ accounts: [SAM], ...unlinked })
    button(view, 'Relier…').click()
    const s = select(view, 'Bénévole pour Sam Staff')
    s.value = 'v2'
    s.dispatchEvent(new Event('change', { bubbles: true }))
    view.crew = { ...unlinked, accountLinks: [{ accountId: 'kc-x', volunteerId: 'v2' }] }
    expect(select(view, 'Bénévole pour Sam Staff').value).toBe('')
    button(view, 'Confirmer').click()
    await flush()
    expect(send).toHaveBeenCalledWith('crew', 'LinkAccount', { accountId: 'kc-2', accountName: 'Sam Staff' })
  })

  it('announces a failed « Confirmer » and keeps the editor open', async () => {
    const { view, notify } = await mount({ accounts: [SAM], ...crewLinked, send: vi.fn().mockRejectedValue(new Error('x')) })
    button(view, 'Relier…').click()
    const s = select(view, 'Bénévole pour Sam Staff')
    s.value = 'v2'
    s.dispatchEvent(new Event('change', { bubbles: true }))
    button(view, 'Confirmer').click()
    await flush()
    expect(notify).toHaveBeenCalledWith("Le lien n'a pas pu être modifié.")
    expect(view.querySelector('select')).not.toBeNull()
  })

  it('a « Confirmer » refused for a homonym says to pick the volunteer in the open list', async () => {
    const refusal = 'Un bénévole avec le nom "Sam Staff" existe déjà.'
    const volunteers = [...crewLinked.volunteers, { id: 'v3', name: 'Sam Staff' }]
    const { view, notify } = await mount({ accounts: [SAM], ...crewLinked, volunteers, send: vi.fn().mockRejectedValue(new Error(refusal)) })
    button(view, 'Relier…').click()
    const s = select(view, 'Bénévole pour Sam Staff')
    s.value = ''
    s.dispatchEvent(new Event('change', { bubbles: true }))
    button(view, 'Confirmer').click()
    await flush()
    expect(notify).toHaveBeenCalledWith(
      'Le lien n\'a pas pu être modifié. Un bénévole avec le nom "Sam Staff" existe déjà : choisis-le dans la liste « Bénévole pour Sam Staff ».')
  })

  it('announces a failed undo', async () => {
    const send = vi.fn().mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('x'))
    const { view, notify } = await mount({ accounts: [SAM], ...crewLinked, send })
    button(view, 'Délier').click()
    await flush()
    ;(notify.mock.calls[0]![1] as { run: () => void }).run()
    await flush()
    expect(notify).toHaveBeenLastCalledWith("Le lien n'a pas pu être rétabli.")
  })

  it('does not nest block markup in a span', async () => {
    const { view } = await mount({ accounts: [SAM], ...crewLinked })
    button(view, 'Relier…').click()
    expect(view.querySelector('span .ds-field, span div')).toBeNull()
    expect(view.textContent).not.toContain('\u00a0')
  })

  it('announces a failed unlink', async () => {
    const { view, notify } = await mount({ accounts: [SAM], ...crewLinked, send: vi.fn().mockRejectedValue(new Error('x')) })
    button(view, 'Délier').click()
    await flush()
    expect(notify).toHaveBeenCalledWith('Le lien n\'a pas pu être modifié.')
  })
})

describe('AdminAccounts — loading and errors', () => {
  const loadingTexts = (view: HTMLElement): string[] =>
    [...view.querySelectorAll('p[role="status"]')].map(p => p.textContent ?? '').filter(Boolean)
  const region = (view: HTMLElement): HTMLElement => {
    const regions = [...view.querySelectorAll<HTMLElement>('p[role="status"]')]
    expect(regions).toHaveLength(1)
    return regions[0]!
  }
  const DOWN = new AccountsApiError(502)
  const errorTitle = (view: HTMLElement): Element | null => view.querySelector('.ds-notice--danger .ds-notice__title')

  /** Mounts on a failed first load; `answer` / `fail` settle the retry. */
  async function mountFailed() {
    let answer!: (accounts: Account[]) => void
    let fail!: (error: Error) => void
    const list = vi.fn<AccountsApi['list']>().mockRejectedValueOnce(DOWN)
      .mockReturnValueOnce(new Promise((resolve, reject) => { answer = resolve; fail = reject }))
    const { view } = await mount({ list })
    return { view, answer: (accounts: Account[]) => answer(accounts), fail: (error: Error) => fail(error) }
  }

  it('the live region is on the page, empty, before it says anything, and stays the same node', async () => {
    let answer!: (accounts: Account[]) => void
    const view = document.createElement('admin-accounts') as AdminAccounts
    view.api = { list: () => new Promise(resolve => { answer = resolve }), grantStaff: vi.fn() }
    document.body.append(view)
    const status = region(view)
    expect(status.textContent).toBe('')
    await flush()
    expect(status.textContent).toBe('Chargement des comptes…')
    expect(status.classList.contains('ds-visually-hidden')).toBe(false)
    const removed: Node[] = []
    const observer = new MutationObserver(records => records.forEach(r => removed.push(...r.removedNodes)))
    observer.observe(view, { childList: true })
    view.crew = { volunteers: [], accountLinks: [] }
    answer([LEA])
    await flush()
    view.crew = { volunteers: [], accountLinks: [] }
    await flush()
    observer.disconnect()
    expect(removed.length).toBeGreaterThan(0)
    expect(removed).not.toContain(status)
    expect(region(view)).toBe(status)
    expect(status.textContent).toBe('')
    // Out of the flow while empty: no gap in the page, but still rendered.
    expect(status.classList.contains('ds-visually-hidden')).toBe(true)
  })

  it('says nothing without an api, even when crew arrives', async () => {
    const view = document.createElement('admin-accounts') as AdminAccounts
    document.body.append(view)
    view.crew = { volunteers: [], accountLinks: [] }
    await flush()
    expect(view.textContent).toBe('')
  })

  it('« Réessayer » replaces the error with the loading text, then focuses the pending heading', async () => {
    const { view, answer } = await mountFailed()
    button(view, 'Réessayer').focus()
    button(view, 'Réessayer').click()
    await flush()
    expect(errorTitle(view)).toBeNull()
    expect(loadingTexts(view)).toEqual(['Chargement des comptes…'])
    answer([LEA])
    await flush()
    expect(loadingTexts(view)).toEqual([])
    expect(document.activeElement?.textContent).toBe('Comptes en attente')
  })

  it('« Réessayer » failing again shows the error and focuses its title', async () => {
    const { view, fail } = await mountFailed()
    button(view, 'Réessayer').focus()
    button(view, 'Réessayer').click()
    await flush()
    expect(errorTitle(view)).toBeNull()
    fail(DOWN)
    await flush()
    expect(loadingTexts(view)).toEqual([])
    expect(errorTitle(view)!.textContent).toBe('Impossible de charger les comptes.')
    expect(document.activeElement).toBe(errorTitle(view))
  })

  it('a retry leaves the focus alone when the admin moved on meanwhile', async () => {
    const { view, answer } = await mountFailed()
    button(view, 'Réessayer').click()
    const elsewhere = document.createElement('input')
    document.body.append(elsewhere)
    elsewhere.focus()
    answer([LEA])
    await flush()
    expect(view.textContent).toContain('Léa Martin')
    expect(document.activeElement).toBe(elsewhere)
  })

  it('the first load never moves the focus, whether it succeeds or fails', async () => {
    await mount()
    expect(document.activeElement).toBe(document.body)
    await mount({ list: vi.fn<AccountsApi['list']>().mockRejectedValue(DOWN) })
    expect(document.activeElement).toBe(document.body)
  })

  it('says it is loading until the accounts arrive', async () => {
    let answer!: (accounts: Account[]) => void
    const list = vi.fn<AccountsApi['list']>().mockReturnValue(new Promise(resolve => { answer = resolve }))
    const { view } = await mount({ list })
    expect(loadingTexts(view)).toEqual(['Chargement des comptes…'])
    view.crew = { volunteers: [], accountLinks: [] }
    expect(loadingTexts(view)).toEqual(['Chargement des comptes…'])
    answer([LEA])
    await flush()
    expect(loadingTexts(view)).toEqual([])
    expect(view.textContent).toContain('Léa Martin')
  })

  it('replaces the loading text with the error', async () => {
    let fail!: (error: Error) => void
    const list = vi.fn<AccountsApi['list']>().mockReturnValue(new Promise((_, reject) => { fail = reject }))
    const { view } = await mount({ list })
    expect(loadingTexts(view)).toEqual(['Chargement des comptes…'])
    fail(new AccountsApiError(502))
    await flush()
    expect(loadingTexts(view)).toEqual([])
    expect(view.querySelector('.ds-notice__title')!.textContent).toBe('Impossible de charger les comptes.')
  })

  it('renders with an empty volunteer list before crew arrives, and again once it does', async () => {
    const view = document.createElement('admin-accounts') as AdminAccounts
    view.api = { list: vi.fn().mockResolvedValue([LEA]), grantStaff: vi.fn() }
    view.ws = { send: vi.fn() }
    document.body.append(view)
    await flush()
    expect(optionLabels(select(view, 'Bénévole pour Léa Martin'))).toEqual([CREATE])
    view.crew = { volunteers: [{ id: 'v1', name: 'Léa Martin' }], accountLinks: [] }
    expect(select(view, 'Bénévole pour Léa Martin').value).toBe('v1')
  })

  it('shows a danger notice on a 502 and « Réessayer » lists again', async () => {
    const list = vi.fn().mockRejectedValueOnce(new AccountsApiError(502)).mockResolvedValueOnce([LEA])
    const { view } = await mount({ list })
    const notice = view.querySelector('.ds-notice--danger')!
    expect(notice.querySelector('.ds-notice__title')!.textContent).toBe('Impossible de charger les comptes.')
    expect(notice.querySelector('.ds-notice__body')!.textContent).toBe('Vérifie la connexion puis réessaie.')
    expect(view.textContent).not.toContain("Le compte technique Keycloak n'est pas configuré.")
    button(notice as HTMLElement, 'Réessayer').click()
    await flush()
    expect(list).toHaveBeenCalledTimes(2)
    expect(view.querySelector('.ds-notice--danger')).toBeNull()
    expect(view.textContent).toContain('Léa Martin')
  })

  it('explains an unconfigured technical account on a 503', async () => {
    const { view } = await mount({ list: vi.fn().mockRejectedValue(new AccountsApiError(503)) })
    expect(view.querySelector('.ds-notice--danger .ds-notice__body')!.textContent)
      .toBe("Le compte technique Keycloak n'est pas configuré.")
  })
})

describe('AdminAccounts — accessibility', () => {
  it('has no axe violation (pending, accounts, editor and error states) and no style attribute', async () => {
    const { view } = await mount({ accounts: [LEA, SAM], volunteers: [{ id: 'v1', name: 'Léa Martin' }] })
    button(view, 'Relier…').click()
    const result = await axe.run(view.closest('main')!)
    expect(result.violations).toEqual([])
    expect(view.querySelector('[style]')).toBeNull()
  })

  it('has no axe violation on the load error notice', async () => {
    const failing = await mount({ list: vi.fn().mockRejectedValue(new AccountsApiError(502)) })
    const failed = await axe.run(failing.view.closest('main')!)
    expect(failed.violations).toEqual([])
    expect(failing.view.querySelector('[style]')).toBeNull()
  })
})
