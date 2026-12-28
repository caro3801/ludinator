import type { AccountLink } from '../../crew/domain/accounts/AccountLink'
import { linkedVolunteerId, suggestVolunteerForAccount } from '../../crew/domain/accounts/suggestVolunteer'
import { ROLE_LABELS } from '../../shared/auth/role'
import { isHomonymRefusal, isVolunteerNameRefusal } from '../../crew/domain/errors/volunteerNameRefusal'
import { normalizeName } from '../../shared/text/normalizeName'
import type { WsClient } from '../../client/WsClient'
import { AccountsApiError, type Account, type AccountsApi } from '../ports/AccountsApi'

/** What the view needs from Crew's projected state (never the account data: that comes from the HTTP API). */
export interface CrewAccountsState {
  volunteers: ReadonlyArray<{ id: string; name: string }>
  accountLinks: ReadonlyArray<AccountLink>
}

export type NotifyWithAction = (message: string, action?: { label: string; run: () => void }) => void

const NOT_CONFIGURED = 503

/** The granted row's button that opens the volunteer list, and that list's label: refusals name them. */
const RELINK = 'Relier…'
const volunteerLabel = (account: Account): string => `Bénévole pour ${account.name}`

let viewIds = 0

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  // Text nodes only: account and volunteer names are never parsed as markup.
  node.append(...children)
  return node
}

/** The page's single toaster lives in the shell. */
function shellNotify(message: string, action?: { label: string; run: () => void }): void {
  document.querySelector('app-shell')?.notify(message, action)
}

/**
 * A LinkAccount refused for the volunteer's name (homonym, too long) says why after the generic message.
 * For a homonym it also says what to do: pick the existing volunteer, `where` naming the row's control —
 * or, `where` null, that this volunteer is linked to another account (so not in the list).
 */
function withNameRefusal(message: string, error: unknown, where: string | null): string {
  const raw = error instanceof Error ? error.message : ''
  if (isHomonymRefusal(raw)) {
    const homonym = raw.replace(/\.$/, '')
    return where === null ? `${message} ${homonym}, relié à un autre compte.` : `${message} ${homonym} : choisis-le dans la liste ${where}.`
  }
  return isVolunteerNameRefusal(raw) ? `${message} ${raw}` : message
}

/**
 * Admin page section: Keycloak accounts without a role (« Comptes en attente ») and accounts with one
 * (« Comptes »), and their link to a Crew volunteer. Accounts come from the HTTP API; links are the
 * `LinkAccount` / `UnlinkAccount` commands, read back from the projected Crew state.
 */
export class AdminAccounts extends HTMLElement {
  api: AccountsApi | null = null
  ws: Pick<WsClient, 'send'> | null = null
  notify: NotifyWithAction = shellNotify

  private crewState: CrewAccountsState = { volunteers: [], accountLinks: [] }
  private accounts: Account[] | null = null
  private failure: AccountsApiError | Error | null = null
  private loadToken = 0
  private readonly busy = new Set<string>()
  private readonly editing = new Set<string>()
  /** The select values the admin chose, kept across re-renders; '' = « Créer ». */
  private readonly choices = new Map<string, string>()
  private pendingHeading?: HTMLElement
  /** Announces the loading: the same node for the view's whole life, on the page before its text changes. */
  private readonly status = el('p', 'ds-visually-hidden')
  private statusTimer?: ReturnType<typeof setTimeout>
  private readonly ids = `admin-accounts-${++viewIds}`

  get crew(): CrewAccountsState {
    return this.crewState
  }

  set crew(state: CrewAccountsState) {
    this.crewState = state
    if (this.isConnected) this.render()
  }

  connectedCallback(): void {
    this.classList.add('ds-sections')
    this.status.setAttribute('role', 'status')
    if (!this.contains(this.status)) this.prepend(this.status)
    if (this.api) this.render()
    void this.load()
  }

  private async load(): Promise<void> {
    if (!this.api) return
    const token = ++this.loadToken
    if (!this.accounts) {
      this.failure = null
      this.render()
      // In a later task: a region inserted with its text would not be announced.
      clearTimeout(this.statusTimer)
      this.statusTimer = setTimeout(() => this.setStatus('Chargement des comptes…'), 0)
    }
    try {
      const accounts = await this.api.list()
      if (token !== this.loadToken) return
      this.accounts = accounts
      this.failure = null
    } catch (error) {
      if (token !== this.loadToken) return
      this.accounts = null
      this.failure = error instanceof Error ? error : new Error('unknown')
    }
    clearTimeout(this.statusTimer)
    this.setStatus('')
    this.render()
  }

  /** « Réessayer » is gone with the error: the focus lands on the outcome, unless the admin moved on meanwhile. */
  private async retry(): Promise<void> {
    await this.load()
    const active = document.activeElement
    if (active && active !== document.body && !this.contains(active)) return
    this.byFocusKey(this.failure ? 'error' : 'pending')?.focus()
  }

  /** Empty, the region is out of the flow (no gap) but still rendered: `display: none` would silence it. */
  private setStatus(text: string): void {
    this.status.textContent = text
    this.status.classList.toggle('ds-visually-hidden', !text)
  }

  /** The volunteers an account's select offers: the unlinked ones plus the account's own current one. */
  private offeredVolunteers(account: Account): Array<{ id: string; name: string }> {
    const current = linkedVolunteerId(this.crewState.accountLinks, account.id)
    const linked = new Set(this.crewState.accountLinks.map(link => link.volunteerId))
    return this.crewState.volunteers
      .filter(v => v.id === current || !linked.has(v.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  }

  /** Whether the account's list offers a volunteer with the account's name (the one a create was refused for). */
  private offersHomonym(account: Account): boolean {
    const key = normalizeName(account.name)
    return this.offeredVolunteers(account).some(v => normalizeName(v.name) === key)
  }

  private render(): void {
    const active = document.activeElement
    const focused = active && this.contains(active) ? (active as HTMLElement).dataset.focusKey : undefined
    // The status region is never removed, not even to be put back.
    for (const child of [...this.childNodes]) if (child !== this.status) child.remove()
    this.append(...this.content())
    // Re-rendering replaces the nodes: put the focus back on the equivalent one.
    if (focused) this.byFocusKey(focused)?.focus()
  }

  private content(): Node[] {
    if (this.failure) return [this.errorNotice(this.failure)]
    if (!this.accounts) return []
    const pending = this.accounts.filter(a => a.role === null)
    const granted = this.accounts.filter(a => a.role !== null)
    return [this.pendingSection(pending), this.grantedSection(granted)]
  }

  private byFocusKey(key: string): HTMLElement | undefined {
    return Array.from(this.querySelectorAll<HTMLElement>('[data-focus-key]')).find(node => node.dataset.focusKey === key)
  }

  private errorNotice(error: Error): HTMLElement {
    const title = el('h2', 'ds-notice__title', 'Impossible de charger les comptes.')
    title.id = `${this.ids}-error`
    title.tabIndex = -1
    title.dataset.focusKey = 'error'
    const icon = document.createElement('ds-icon')
    icon.setAttribute('name', 'close')
    icon.classList.add('ds-notice__icon')
    const retry = el('button', 'ds-button ds-button--secondary', 'Réessayer')
    retry.type = 'button'
    retry.addEventListener('click', () => void this.retry())
    const body = error instanceof AccountsApiError && error.status === NOT_CONFIGURED
      ? "Le compte technique Keycloak n'est pas configuré."
      : 'Vérifie la connexion puis réessaie.'
    const notice = el('section', 'ds-notice ds-notice--danger', icon, title,
      el('p', 'ds-notice__body', body), el('div', 'ds-notice__actions', retry))
    notice.setAttribute('aria-labelledby', title.id)
    return notice
  }

  private section(title: string, id: string, ...content: Node[]): HTMLElement {
    const heading = el('h2', undefined, title)
    heading.id = `${this.ids}-${id}`
    heading.tabIndex = -1
    heading.dataset.focusKey = id
    if (id === 'pending') this.pendingHeading = heading
    const section = el('section', 'ds-section', heading, ...content)
    section.setAttribute('aria-labelledby', heading.id)
    return section
  }

  /** What the select shows and the payload sends: one source. A remembered choice no longer offered is dropped. */
  private chosenVolunteerId(account: Account): string {
    const stored = this.choices.get(account.id)
    if (stored !== undefined) {
      if (stored === '' || this.offeredVolunteers(account).some(v => v.id === stored)) return stored
      this.choices.delete(account.id)
    }
    return linkedVolunteerId(this.crewState.accountLinks, account.id)
      ?? suggestVolunteerForAccount(account.name, this.crewState.volunteers, this.crewState.accountLinks) ?? ''
  }

  /** « Bénévole pour <nom> »: « Créer « <nom> » » (empty value) then the offered volunteers. */
  private volunteerField(account: Account): HTMLElement {
    const id = `${this.ids}-vol-${account.id}`
    const select = el('select', 'ds-field__input')
    select.id = id
    select.dataset.focusKey = `${account.id}:select`
    select.append(new Option(`Créer « ${account.name} »`, ''))
    for (const volunteer of this.offeredVolunteers(account)) select.append(new Option(volunteer.name, volunteer.id))
    select.value = this.chosenVolunteerId(account)
    select.addEventListener('change', () => this.choices.set(account.id, select.value))
    const label = el('label', 'ds-field__label', volunteerLabel(account))
    label.htmlFor = id
    const error = el('p', 'ds-field__error')
    error.id = `${id}-error`
    error.setAttribute('aria-live', 'polite')
    select.setAttribute('aria-describedby', error.id)
    return el('div', 'ds-field', label, select, error)
  }

  private actionButton(accountId: string, variant: 'primary' | 'secondary', label: string, run: () => void): HTMLButtonElement {
    const button = el('button', `ds-button ds-button--${variant}`, label)
    button.type = 'button'
    button.dataset.focusKey = `${accountId}:${label}`
    if (this.busy.has(accountId)) button.setAttribute('aria-disabled', 'true')
    button.addEventListener('click', () => {
      if (this.busy.has(accountId)) return
      run()
    })
    return button
  }

  private row(account: Account, info: Node[], ...actions: Node[]): HTMLLIElement {
    return el('li', undefined,
      el('div', 'ds-list__item', el('span', 'ds-list__title', account.name), el('span', 'ds-list__meta', account.username), ...info),
      ...actions)
  }

  private pendingSection(pending: Account[]): HTMLElement {
    const rows = pending.map(account => this.row(account, [this.volunteerField(account)],
      el('div', 'ds-list__actions',
        this.actionButton(account.id, 'primary', "Donner l'accès staff", () => void this.grant(account, pending)))))
    const content = rows.length > 0 ? el('ul', 'ds-list', ...rows) : el('p', undefined, 'Aucun compte en attente.')
    return this.section('Comptes en attente', 'pending', content)
  }

  private grantedSection(granted: Account[]): HTMLElement {
    const rows = granted.map(account => {
      const volunteerId = linkedVolunteerId(this.crewState.accountLinks, account.id)
      const volunteer = this.crewState.volunteers.find(v => v.id === volunteerId)
      const status = el('ds-status', undefined, ROLE_LABELS[account.role!])
      const link = el('span', 'ds-list__meta', volunteer ? `Relié à ${volunteer.name}` : 'Non relié')
      const info = [status, link]
      if (this.editing.has(account.id)) return this.row(account, [...info, this.volunteerField(account)], this.editorActions(account))
      const actions = el('div', 'ds-list__actions',
        this.actionButton(account.id, 'secondary', RELINK, () => this.openEditor(account)))
      if (volunteer) {
        actions.append(this.actionButton(account.id, 'secondary', 'Délier', () => void this.unlink(account, volunteer.id)))
      }
      return this.row(account, info, actions)
    })
    return this.section('Comptes', 'granted', el('ul', 'ds-list', ...rows))
  }

  private editorActions(account: Account): HTMLElement {
    return el('div', 'ds-list__actions',
      this.actionButton(account.id, 'primary', 'Confirmer', () => void this.confirmLink(account)),
      this.actionButton(account.id, 'secondary', 'Annuler', () => this.closeEditor(account)))
  }

  private openEditor(account: Account): void {
    this.editing.add(account.id)
    this.render()
    this.byFocusKey(`${account.id}:select`)?.focus()
  }

  private closeEditor(account: Account): void {
    this.editing.delete(account.id)
    this.choices.delete(account.id)
    this.render()
  }

  private linkPayload(account: Account): { accountId: string; accountName: string; volunteerId?: string } {
    const volunteerId = this.chosenVolunteerId(account)
    return volunteerId
      ? { accountId: account.id, accountName: account.name, volunteerId }
      : { accountId: account.id, accountName: account.name }
  }

  private async withBusy(accountId: string, run: () => Promise<void>): Promise<void> {
    this.busy.add(accountId)
    for (const button of this.querySelectorAll<HTMLElement>('button[data-focus-key]')) {
      if (button.dataset.focusKey?.startsWith(`${accountId}:`)) button.setAttribute('aria-disabled', 'true')
    }
    try {
      await run()
    } finally {
      this.busy.delete(accountId)
    }
  }

  private async grant(account: Account, pending: Account[]): Promise<void> {
    const index = pending.findIndex(a => a.id === account.id)
    const payload = this.linkPayload(account)
    await this.withBusy(account.id, async () => {
      try {
        await this.api!.grantStaff(account.id)
      } catch {
        this.notify(`Impossible de donner l'accès à ${account.name}.`)
        return
      }
      try {
        await this.ws!.send('crew', 'LinkAccount', payload)
        this.notify(`Accès staff donné à ${account.name}`)
      } catch (error) {
        // The account is now in « Comptes »: its row offers « Relier… » to open the list.
        this.notify(withNameRefusal('Accès donné, mais le lien au bénévole a échoué.', error, this.offersHomonym(account) ? `avec « ${RELINK} »` : null))
      }
      this.choices.delete(account.id)
      await this.load()
      if (this.failure) this.byFocusKey('error')?.focus()
      else this.focusPendingRow(index)
    })
    this.render()
  }

  /** After a validation the row is gone: focus lands on the row that took its place, else on the heading. */
  private focusPendingRow(index: number): void {
    const selects = this.querySelectorAll<HTMLElement>('section:first-of-type li select')
    const next = selects[index] ?? selects[index - 1]
    ;(next ?? this.pendingHeading)?.focus()
  }

  private async confirmLink(account: Account): Promise<void> {
    const current = linkedVolunteerId(this.crewState.accountLinks, account.id)
    if (current && this.chosenVolunteerId(account) === current) {
      this.closeEditor(account)
      return
    }
    const payload = this.linkPayload(account)
    await this.withBusy(account.id, async () => {
      try {
        await this.ws!.send('crew', 'LinkAccount', payload)
        this.editing.delete(account.id)
        this.choices.delete(account.id)
      } catch (error) {
        // The editor stays open: the list is on screen, under its label.
        this.notify(withNameRefusal("Le lien n'a pas pu être modifié.", error, this.offersHomonym(account) ? `« ${volunteerLabel(account)} »` : null))
      }
    })
    this.render()
  }

  private async unlink(account: Account, volunteerId: string): Promise<void> {
    await this.withBusy(account.id, async () => {
      try {
        await this.ws!.send('crew', 'UnlinkAccount', { accountId: account.id })
      } catch {
        this.notify("Le lien n'a pas pu être modifié.")
        return
      }
      this.notify('Lien retiré', {
        label: 'Annuler',
        run: () => {
          this.ws!.send('crew', 'LinkAccount', { accountId: account.id, accountName: account.name, volunteerId })
            .catch(() => this.notify("Le lien n'a pas pu être rétabli."))
        },
      })
    })
    this.render()
  }
}

if (!customElements.get('admin-accounts')) customElements.define('admin-accounts', AdminAccounts)

declare global {
  interface HTMLElementTagNameMap {
    'admin-accounts': AdminAccounts
  }
}
