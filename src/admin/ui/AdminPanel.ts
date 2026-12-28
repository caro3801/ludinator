import type { CurrentUser } from '../../auth/domain/CurrentUser'
import { isAllowed } from '../../shell/domain/roleVisibility'

/**
 * What the panel needs from the page's WsClient (port). An irreversible reset goes through
 * `sendNow`: never queued offline, never replayed later behind the admin's back.
 */
export interface AdminCommands {
  sendNow(module: string, action: string, payload?: unknown): Promise<unknown>
}

/** Rejections the panel words itself; 'forbidden' is already announced by the shell. */
const OFFLINE = 'offline'
const FORBIDDEN = 'forbidden'
const NBSP = '\u00a0'

interface ResettableModule {
  readonly id: 'crew' | 'fest'
  readonly label: string
  /** Sentence inserted between « Toutes les données … effacées. » and the irreversibility warning. */
  readonly extraWarning?: string
}

/** What an inline confirmation says and does; shared by the module reset and the names erasure. */
interface Confirmation {
  readonly title: string
  readonly body: string
  readonly confirmLabel: string
  readonly run: () => Promise<void>
}

const RESETTABLE_MODULES: ReadonlyArray<ResettableModule> = [
  { id: 'crew', label: 'Crew', extraWarning: 'Les jours du festival, utilisés par Fest, et les liens des comptes seront aussi effacés.' },
  { id: 'fest', label: 'Fest', extraWarning: 'Les noms des participant·es seront aussi effacés.' },
]

let panelIds = 0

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

function dsButton(variant: 'danger' | 'secondary', label: string, onClick: () => void): HTMLButtonElement {
  const button = el('button', `ds-button ds-button--${variant}`, label)
  button.type = 'button'
  button.addEventListener('click', onClick)
  return button
}

function dsIcon(name: string): HTMLElement {
  const icon = document.createElement('ds-icon')
  icon.setAttribute('name', name)
  icon.classList.add('ds-notice__icon')
  return icon
}

/** The page's single toaster lives in the shell. */
function shellNotify(message: string): void {
  document.querySelector('app-shell')?.notify(message)
}

/**
 * Administration page content. Staff: « Réservé aux admins » notice.
 * Admin: one row per module with « Réinitialiser <Module> », confirmed inline (irreversible).
 * The reset is a `ResetModule` command; the resulting `state` broadcast re-renders the module pages.
 */
export class AdminPanel extends HTMLElement {
  /** The page's WsClient, set by src/admin/admin.ts. */
  ws: AdminCommands | null = null
  /** The `<admin-accounts>` view built by src/admin/admin.ts; shown to admins only, under the title. */
  accounts: HTMLElement | null = null
  /** The `<admin-edition id="edition">` view built by src/admin/admin.ts; admins only, after the accounts. */
  edition: HTMLElement | null = null
  /** Passing messages; defaults to the shell's toaster. */
  notify: (message: string) => void = shellNotify

  private currentUser: CurrentUser | null = null
  private readonly ids = `admin-panel-${++panelIds}`

  get user(): CurrentUser | null {
    return this.currentUser
  }

  set user(user: CurrentUser | null) {
    this.currentUser = user
    if (this.isConnected) this.render()
  }

  connectedCallback(): void {
    this.classList.add('ds-sections')
    this.render()
  }

  private render(): void {
    const user = this.currentUser
    if (!user) {
      this.replaceChildren()
      return
    }
    if (!isAllowed('admin', user.role)) {
      this.renderAdminsOnly()
      return
    }
    const accounts = this.accounts ? [this.accounts] : []
    const edition = this.edition ? [this.edition] : []
    const resetSlot = el('div', 'ds-notice-slot')
    const dataSlot = el('div', 'ds-notice-slot')
    this.replaceChildren(el('h1', undefined, 'Administration'), ...accounts, ...edition,
      this.section('reset', 'Réinitialiser un module', RESETTABLE_MODULES.map(module => this.moduleRow(module, resetSlot)), resetSlot),
      this.section('data', 'Données personnelles', [this.eraseNamesRow(dataSlot)], dataSlot))
  }

  /** A named section: its rows, then the slot where their confirmations open. */
  private section(id: string, title: string, rows: HTMLLIElement[], slot: HTMLElement): HTMLElement {
    const heading = el('h2', undefined, title)
    heading.id = `${this.ids}-${id}`
    const section = el('section', 'ds-section', heading, el('ul', 'ds-list', ...rows), slot)
    section.setAttribute('aria-labelledby', heading.id)
    return section
  }

  private renderAdminsOnly(): void {
    const title = el('h2', 'ds-notice__title', 'Réservé aux admins')
    title.id = `${this.ids}-restricted`
    // Inserted once the user is known: focusing the title announces it (design system rule).
    title.tabIndex = -1
    const notice = el('section', 'ds-notice ds-notice--warning',
      dsIcon('warning'), title,
      el('p', 'ds-notice__body', "L'administration de Ludinator est réservée aux comptes admin."))
    notice.setAttribute('aria-labelledby', title.id)
    this.replaceChildren(el('h1', undefined, 'Administration'), notice)
    title.focus()
  }

  private moduleRow(module: ResettableModule, slot: HTMLElement): HTMLLIElement {
    const reset = dsButton('danger', `Réinitialiser ${module.label}`, () => this.askConfirmation({
      title: `Réinitialiser ${module.label}${NBSP}?`,
      body: ['Toutes les données ' + module.label + ' seront effacées.', module.extraWarning, 'Cette action est irréversible.'].filter(Boolean).join(' '),
      confirmLabel: 'Confirmer la réinitialisation',
      run: () => this.reset(module),
    }, reset, slot))
    return el('li', undefined,
      el('div', 'ds-list__item', el('span', 'ds-list__title', module.label)),
      el('div', 'ds-list__actions', reset))
  }

  private eraseNamesRow(slot: HTMLElement): HTMLLIElement {
    const label = 'Effacer les noms des participant·es'
    const erase = dsButton('danger', label, () => this.askConfirmation({
      title: `${label}${NBSP}?`,
      body: "Tous les noms d'inscrit·es seront effacés. Les inscriptions restent, mais sans nom. Cette action est irréversible.",
      confirmLabel: "Confirmer l'effacement",
      run: () => this.eraseNames(),
    }, erase, slot))
    return el('li', undefined,
      el('div', 'ds-list__item', el('span', 'ds-list__title', label), el('span', 'ds-list__meta', 'Les inscriptions restent, sans nom.')),
      el('div', 'ds-list__actions', erase))
  }

  /** Inline confirmation (no native confirm(), no delayed send): the action is irreversible. */
  private askConfirmation(confirmation: Confirmation, opener: HTMLButtonElement, slot: HTMLElement): void {
    const close = (): void => {
      slot.replaceChildren()
      opener.focus()
    }
    const confirm = dsButton('danger', confirmation.confirmLabel, () => {
      close()
      void confirmation.run()
    })
    const cancel = dsButton('secondary', 'Annuler', close)
    const title = el('h3', 'ds-notice__title', confirmation.title)
    title.id = `${this.ids}-confirm`
    // Focus lands on the title so the irreversibility warning is read; Tab then reaches « Confirmer ».
    title.tabIndex = -1
    const warning = el('p', 'ds-notice__body', confirmation.body)
    warning.id = `${this.ids}-confirm-warning`
    const notice = el('section', 'ds-notice ds-notice--warning',
      dsIcon('warning'), title, warning,
      el('div', 'ds-notice__actions', confirm, cancel))
    notice.setAttribute('aria-labelledby', title.id)
    notice.setAttribute('aria-describedby', warning.id)
    // One confirmation at a time on the page: the other section's slot is emptied.
    for (const other of this.querySelectorAll(':scope > section > .ds-notice-slot')) other.replaceChildren()
    slot.replaceChildren(notice)
    title.focus()
  }

  private async eraseNames(): Promise<void> {
    try {
      if (!this.ws) throw new Error(OFFLINE)
      await this.ws.sendNow('fest', 'ErasePersonNames', {})
      this.notify('Noms effacés')
    } catch (error) {
      const reason = error instanceof Error ? error.message : ''
      if (reason === FORBIDDEN) return
      this.notify(reason === OFFLINE ? 'Hors ligne : effacement impossible.' : "L'effacement des noms a échoué.")
    }
  }

  private async reset(module: ResettableModule): Promise<void> {
    try {
      if (!this.ws) throw new Error(OFFLINE)
      await this.ws.sendNow('admin', 'ResetModule', { module: module.id })
      this.notify(`${module.label} réinitialisé`)
    } catch (error) {
      const reason = error instanceof Error ? error.message : ''
      if (reason === FORBIDDEN) return // the shell's « Action refusée » toast stands
      this.notify(reason === OFFLINE
        ? 'Hors ligne : réinitialisation impossible.'
        : `La réinitialisation de ${module.label} a échoué.`)
    }
  }
}

if (!customElements.get('admin-panel')) customElements.define('admin-panel', AdminPanel)

declare global {
  interface HTMLElementTagNameMap {
    'admin-panel': AdminPanel
  }
}
