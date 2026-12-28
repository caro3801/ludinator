import type { WsClient } from '../../client/WsClient'
import { frenchDateLabel } from '../../shared/edition/editionDays'
import { CURRENT_EDITION } from '../../shared/edition'
import { fieldRow } from '../../shared/ui/dom'
import type { NotifyWithAction } from './AdminAccounts'

const FORBIDDEN = 'forbidden'
const SAVED = 'Jours du festival enregistrés'
const FRAGMENT = '#edition'

let viewIds = 0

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

/** The page's single toaster lives in the shell. */
function shellNotify(message: string, action?: { label: string; run: () => void }): void {
  document.querySelector('app-shell')?.notify(message, action)
}

/**
 * Admin page section « Édition »: the festival days of the current edition (ISO dates).
 * Each change is a `SetEditionDays` command carrying the full sorted list; the days shown come
 * from the projected Crew state (`editionDays`). The `#edition` fragment focuses the title.
 */
export class AdminEdition extends HTMLElement {
  ws: Pick<WsClient, 'send'> | null = null
  /** Passing messages; defaults to the shell's toaster. */
  notify: NotifyWithAction = shellNotify

  private days: string[] = []
  private heading?: HTMLElement
  private list?: HTMLUListElement
  private input?: HTMLInputElement
  private error?: HTMLElement
  private errorText?: HTMLElement
  private readonly ids = `admin-edition-${++viewIds}`
  private readonly onHashChange = (): void => this.focusOnFragment()

  get editionDays(): string[] {
    return this.days
  }

  set editionDays(dates: string[]) {
    this.days = [...dates].sort()
    if (this.isConnected) this.renderList()
  }

  connectedCallback(): void {
    if (!this.id) this.id = 'edition'
    this.build()
    window.addEventListener('hashchange', this.onHashChange)
    this.focusOnFragment()
  }

  disconnectedCallback(): void {
    window.removeEventListener('hashchange', this.onHashChange)
  }

  private focusOnFragment(): void {
    if (location.hash !== FRAGMENT || !this.heading) return
    this.heading.focus()
    this.heading.scrollIntoView?.()
  }

  /** Built once: the field (and its permanent live region) survives state broadcasts. */
  private build(): void {
    const heading = el('h2', undefined, 'Édition')
    heading.id = `${this.ids}-title`
    heading.tabIndex = -1
    this.heading = heading
    this.list = el('ul', 'ds-list')

    const inputId = `${this.ids}-date`
    const errorId = `${this.ids}-error`
    const input = el('input', 'ds-field__input')
    input.type = 'date'
    input.id = inputId
    input.setAttribute('aria-describedby', errorId)
    input.addEventListener('input', () => this.clearError())
    this.input = input
    const label = el('label', 'ds-field__label', 'Jour du festival')
    label.htmlFor = inputId
    const errorText = el('span')
    const error = el('p', 'ds-field__error')
    error.id = errorId
    error.setAttribute('aria-live', 'polite')
    this.error = error
    this.errorText = errorText
    const add = el('button', 'ds-button ds-button--primary', 'Ajouter le jour')
    add.type = 'button'
    add.addEventListener('click', () => void this.add())
    const field = el('div', 'ds-field', label, fieldRow(input, add), error)

    const content = el('div', 'ds-stack', el('p', undefined, CURRENT_EDITION.label), this.list, field)
    const section = el('section', 'ds-section', heading, content)
    section.setAttribute('aria-labelledby', heading.id)
    this.replaceChildren(section)
    this.renderList()
  }

  private renderList(): void {
    if (!this.list) return
    if (this.days.length === 0) {
      this.list.replaceChildren(el('li', undefined, el('div', 'ds-list__item', el('span', 'ds-list__title', 'Aucun jour configuré.'))))
      return
    }
    this.list.replaceChildren(...this.days.map(date => this.row(date)))
  }

  private row(date: string): HTMLLIElement {
    const label = frenchDateLabel(date, { year: true })
    const remove = el('button', 'ds-button ds-button--secondary', 'Retirer')
    remove.type = 'button'
    remove.setAttribute('aria-label', `Retirer ${label}`)
    remove.addEventListener('click', () => void this.removeDay(date))
    return el('li', undefined,
      el('div', 'ds-list__item', el('span', 'ds-list__title', label)),
      el('div', 'ds-list__actions', remove))
  }

  private async add(): Promise<void> {
    const date = this.input?.value ?? ''
    if (!date) return this.rejectDate('Choisis une date.')
    if (this.days.includes(date)) return this.rejectDate('Ce jour est déjà dans la liste.')
    if (!(await this.save([...this.days, date].sort()))) return
    if (this.input) this.input.value = ''
    this.notify(SAVED)
  }

  private async removeDay(date: string): Promise<void> {
    if (!(await this.save(this.days.filter(d => d !== date)))) return
    // The removed row is gone: keep the focus inside the section.
    this.heading?.focus()
    this.notify(`${frenchDateLabel(date, { year: true })} retiré`, {
      label: 'Annuler',
      run: () => void this.restoreDay(date),
    })
  }

  /** Undo of a removal: starts from the days of the moment, which may have changed since. */
  private async restoreDay(date: string): Promise<void> {
    if (!this.ws) return
    const label = frenchDateLabel(date, { year: true })
    try {
      await this.ws.send('crew', 'SetEditionDays', { dates: [...new Set([...this.days, date])].sort() })
    } catch (error) {
      // 'forbidden' is already announced by the shell's « Action refusée » toast.
      if (!(error instanceof Error && error.message === FORBIDDEN)) this.notify(`${label} n'a pas pu être remis.`)
      return
    }
    this.clearError()
    this.notify(`${label} remis`)
  }

  /** Sends the full list; a refusal is shown under the field. */
  private async save(dates: string[]): Promise<boolean> {
    if (!this.ws) return false
    try {
      await this.ws.send('crew', 'SetEditionDays', { dates })
    } catch (error) {
      const reason = error instanceof Error ? error.message : ''
      // 'forbidden' is already announced by the shell's « Action refusée » toast.
      if (reason && reason !== FORBIDDEN) this.showError(reason)
      return false
    }
    this.clearError()
    return true
  }

  /** A date refused before anything is sent: say why and go back to the field. */
  private rejectDate(message: string): void {
    this.showError(message)
    this.input?.focus()
  }

  private showError(message: string): void {
    if (!this.error || !this.errorText || !this.input) return
    const icon = document.createElement('ds-icon')
    icon.setAttribute('name', 'warning')
    this.errorText.textContent = message
    this.error.replaceChildren(icon, this.errorText)
    this.input.setAttribute('aria-invalid', 'true')
  }

  private clearError(): void {
    this.error?.replaceChildren()
    this.input?.removeAttribute('aria-invalid')
  }
}

if (!customElements.get('admin-edition')) customElements.define('admin-edition', AdminEdition)

declare global {
  interface HTMLElementTagNameMap {
    'admin-edition': AdminEdition
  }
}
