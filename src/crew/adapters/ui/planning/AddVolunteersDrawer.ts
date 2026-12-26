import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import type { CrewView } from '../../../application/planning/CrewView'
import { el, field, shellToast, type Field } from '../../../../shared/ui/dom'
import { MAX_PERSON_NAME_LENGTH } from '../../../../shared/text/personName'
import { normalizeName } from '../../../../shared/text/normalizeName'
import type { BulkAddVolunteers } from './BulkAddVolunteers'
import './BulkAddVolunteers'
import { refusalMessage } from './refusals'

/** « Voir la fiche » of a person just added: detail { volunteerId }. Also fired while the panel is closed. */
export const VIEW_VOLUNTEER = 'view-volunteer'

/** A person being added: the server's agreement carries no id, a received state gives it. */
interface Addition {
  name: string
  /** Ids that cannot be this person: seen before the command was sent, or taken by an earlier addition. */
  known: Set<string>
  id: string | null
}

function section(id: string, title: string, content: HTMLElement): HTMLElement {
  const heading = el('h3', undefined, title)
  heading.id = id
  const node = el('section', 'ds-section', heading, content)
  node.setAttribute('aria-labelledby', id)
  return node
}

/**
 * « Ajouter des bénévoles »: one person at a time (chain add), or a pasted list. Built once and kept by the
 * screen, so the typed text survives a received state and a closed panel.
 */
export class AddVolunteersDrawer extends HTMLElement {
  send: (action: string, payload: unknown) => Promise<unknown> = () => Promise.reject(new Error('not connected'))
  /** Injectable for tests; defaults to the shell's toaster. */
  toast: (options: ToastOptions) => void = shellToast

  /** Every id received so far: someone hidden by a pending deletion, then restored, is not new. */
  private readonly seen = new Set<string>()
  /** Additions whose person has not shown up yet, oldest first. */
  private awaited: Addition[] = []
  /** « Voir la fiche » asked before the person showed up. */
  private toOpen: Addition | null = null
  private name?: Field<HTMLInputElement>
  private readonly list: BulkAddVolunteers = document.createElement('bulk-add-volunteers')

  /** To be set for every state, even while the panel is closed: « Voir la fiche » may wait for one. */
  set view(view: CrewView) {
    this.adopt(view)
    for (const { id } of view.volunteers) this.seen.add(id)
    this.list.existingNames = view.volunteers.map(v => v.name)
    if (this.toOpen?.id) this.open(this.toOpen)
  }

  connectedCallback(): void {
    this.classList.add('ds-sections')
    if (!this.name) this.build()
  }

  focusName(): void {
    this.name?.control.focus()
  }

  private build(): void {
    const input = el('input')
    input.type = 'text'
    input.autocomplete = 'off'
    input.maxLength = MAX_PERSON_NAME_LENGTH
    input.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return
      e.preventDefault()
      this.addOne()
    })
    const add = el('button', 'ds-button ds-button--secondary', 'Ajouter')
    add.type = 'button'
    add.addEventListener('click', () => this.addOne())
    this.name = field('Nom', input, undefined, add)
    this.list.send = (action, payload) => this.send(action, payload)
    this.list.toast = o => this.toast(o)
    this.replaceChildren(
      section('add-volunteers-one', 'Un·e bénévole', this.name.root),
      section('add-volunteers-list', 'Coller une liste', this.list))
  }

  private addOne(): void {
    const { control, setError } = this.name!
    const name = control.value.trim()
    control.focus()
    if (name === '') return setError('Indique un nom.')
    control.value = ''
    // Cleared here, not on agreement: the agreement for this name must not hide the refusal of another one.
    setError(null)
    const addition: Addition = { name, known: new Set(this.seen), id: null }
    this.awaited.push(addition)
    this.send('CreateVolunteer', { name }).then(
      () => this.toast({ message: `${name} ajouté·e`, actionLabel: 'Voir la fiche', onAction: () => this.open(addition) }),
      err => {
        this.awaited = this.awaited.filter(a => a !== addition)
        setError(refusalMessage(err))
        if (control.value === '') control.value = name
      })
  }

  /** Gives each awaited addition its person: same name, id unknown when sent, one person per addition. */
  private adopt(view: CrewView): void {
    for (const addition of this.awaited) {
      const wanted = normalizeName(addition.name)
      const id = view.volunteers.find(v => !addition.known.has(v.id) && normalizeName(v.name) === wanted)?.id
      if (id === undefined) continue
      addition.id = id
      for (const other of this.awaited) other.known.add(id)
    }
    this.awaited = this.awaited.filter(a => a.id === null)
  }

  private open(addition: Addition): void {
    this.toOpen = addition.id === null ? addition : null
    if (addition.id === null) return
    this.dispatchEvent(new CustomEvent(VIEW_VOLUNTEER, { detail: { volunteerId: addition.id }, bubbles: true }))
  }
}

if (!customElements.get('add-volunteers-drawer')) customElements.define('add-volunteers-drawer', AddVolunteersDrawer)

declare global {
  interface HTMLElementTagNameMap {
    'add-volunteers-drawer': AddVolunteersDrawer
  }
}
