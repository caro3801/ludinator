import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import type { CrewView } from '../../../application/planning/CrewView'
import { el, field, section, shellToast, type Field } from '../../../../shared/ui/dom'
import { MAX_PERSON_NAME_LENGTH } from '../../../../shared/text/personName'
import { normalizeName } from '../../../../shared/text/normalizeName'
import { withReason } from '../../../../shared/text/withReason'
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

/** A name the server refused, to be corrected; `reason` is null when the shell announces it (« forbidden »). */
interface Refusal {
  name: string
  reason: string | null
}

function waitingText(count: number): string {
  return count === 1
    ? 'Hors ligne : 1 ajout en attente, envoyé au retour de la connexion.'
    : `Hors ligne : ${count} ajouts en attente, envoyés au retour de la connexion.`
}

function refusedText(refusals: readonly Refusal[]): string {
  const [first] = refusals
  if (refusals.length === 1 && first?.reason) {
    return withReason(`${first.name} n'a pas été ajouté·e`, first.reason)
  }
  const names = refusals.map(r => r.name).join(', ')
  return `${refusals.length} bénévoles n'ont pas été ajouté·es : ${names}. Rouvre « Ajouter des bénévoles » pour voir pourquoi.`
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
  /** Refused names not dealt with yet, oldest first. */
  private refused: Refusal[] = []
  /** The one put back in the field: changing it, or sending the field, deals with it. */
  private returned: Refusal | null = null
  /** Refused while the panel was closed, and not said yet. */
  private untold: Refusal[] = []
  /** Names sent from the field and not answered yet. */
  private pending = 0
  /** The error shown is « Indique un nom. », not a refusal. */
  private asksName = false
  private isOnline = true
  private name?: Field<HTMLInputElement>
  /** Permanent live region: only its text changes. */
  private readonly waitingStatus = el('p')
  private readonly list: BulkAddVolunteers = document.createElement('bulk-add-volunteers')

  /** To be set for every state, even while the panel is closed: « Voir la fiche » may wait for one. */
  set view(view: CrewView) {
    this.adopt(view)
    for (const { id } of view.volunteers) this.seen.add(id)
    this.list.existingNames = view.volunteers.map(v => v.name)
    if (this.toOpen?.id) this.open(this.toOpen)
  }

  set online(online: boolean) {
    this.isOnline = online
    this.syncWaiting()
  }

  connectedCallback(): void {
    this.classList.add('ds-sections')
    if (!this.name) this.build()
    if (this.asksName) this.showReasons()
    // The panel shows the refusals itself.
    this.untold = []
  }

  focusName(): void {
    this.name?.control.focus()
  }

  /** The person went on with something else: a sheet asked and not there yet must not replace it later. */
  forgetAskedSheet(): void {
    this.toOpen = null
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
    input.addEventListener('input', () => this.nameChanged())
    const add = el('button', 'ds-button ds-button--secondary', 'Ajouter')
    add.type = 'button'
    add.addEventListener('click', () => this.addOne())
    this.name = field('Nom', input, undefined, add)
    this.list.send = (action, payload) => this.send(action, payload)
    this.list.toast = o => this.toast(o)
    this.waitingStatus.setAttribute('role', 'status')
    this.replaceChildren(
      section('add-volunteers-one', el('h3', undefined, 'Un·e bénévole'), this.name.root, this.waitingStatus),
      section('add-volunteers-list', el('h3', undefined, 'Coller une liste'), this.list))
  }

  private addOne(): void {
    const { control } = this.name!
    const name = control.value.trim()
    control.focus()
    control.value = ''
    // Here, not on agreement: the agreement for this name must not hide the refusal of another one.
    this.showRefusals()
    if (name === '') {
      if (this.refused.length === 0) {
        this.showError('Indique un nom.')
        this.asksName = true
      }
      return
    }
    const addition: Addition = { name, known: new Set(this.seen), id: null }
    this.awaited.push(addition)
    this.pending++
    this.syncWaiting()
    this.send('CreateVolunteer', { name }).then(
      // Waits for an open « Annuler »: replacing it would send the deletion it can still cancel.
      () => this.toast({
        message: `${name} ajouté·e`, actionLabel: 'Voir la fiche', onAction: () => this.open(addition), waitForAction: true,
      }),
      err => {
        this.awaited = this.awaited.filter(a => a !== addition)
        this.refuse({ name, reason: refusalMessage(err) })
      }).finally(() => {
      this.pending--
      this.syncWaiting()
      this.tellRefusals()
    })
  }

  /** The error goes away once it is no longer about what is typed; the other refusals stay. */
  private nameChanged(): void {
    const name = this.name!.control.value.trim()
    if (this.returned && name !== this.returned.name) {
      this.refused = this.refused.filter(r => r !== this.returned)
      this.returned = null
      this.showReasons()
    } else if (this.asksName && name !== '') {
      this.showReasons()
    }
  }

  private refuse(refusal: Refusal): void {
    this.refused.push(refusal)
    if (!this.isConnected && refusal.reason !== null) this.untold.push(refusal)
    this.showRefusals()
  }

  /**
   * Every reason under the field, and the oldest refused name back in it if it is empty: the text typed since
   * is never overwritten, the other names follow one by one.
   */
  private showRefusals(): void {
    const { control } = this.name!
    if (control.value === '') {
      this.refused = this.refused.filter(r => r !== this.returned)
      this.returned = this.refused[0] ?? null
      if (this.returned) {
        control.value = this.returned.name
        // Selected: whoever goes on with the next name replaces it instead of typing after it.
        control.select()
      }
    }
    this.showReasons()
  }

  private showReasons(): void {
    this.asksName = false
    const reasons = this.refused.flatMap(r => r.reason === null ? [] : [this.reasonOf(r, r.reason)])
    this.showError(reasons.length > 0 ? reasons.join(' ') : null)
  }

  private showError(message: string | null): void {
    const { control, root, setError } = this.name!
    setError(message)
    // With enlarged text the error may be below what is visible. Only for whoever is in this field.
    if (message === null || document.activeElement !== control) return
    root.querySelector('.ds-field__error')?.scrollIntoView?.({ block: 'nearest' })
    control.scrollIntoView?.({ block: 'nearest' })
  }

  /** The reason, with the name it is about unless it is quoted or obvious. */
  private reasonOf(refusal: Refusal, reason: string): string {
    const obvious = refusal === this.returned && this.refused.length === 1
    return obvious || reason.includes(`"${refusal.name}"`) ? reason : `${refusal.name} : ${reason}`
  }

  /** Once every answer is there: a toast without action is replaced by the next one, before it can be read. */
  private tellRefusals(): void {
    if (this.pending > 0 || this.untold.length === 0) return
    this.toast({ message: refusedText(this.untold), waitForAction: true })
    this.untold = []
  }

  private syncWaiting(): void {
    const text = this.isOnline || this.pending === 0 ? '' : waitingText(this.pending)
    if (this.waitingStatus.textContent !== text) this.waitingStatus.textContent = text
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
