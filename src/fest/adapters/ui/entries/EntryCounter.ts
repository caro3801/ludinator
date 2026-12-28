import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import '../../../../design-system/components/DsStepper'
import type { DsStepper } from '../../../../design-system/components/DsStepper'
import { el, parts, shellToast } from '../../../../shared/ui/dom'
import { replaceKeepingFocus } from '../../../../shared/ui/guardedButton'
import { PendingDeletions } from '../../../../shared/ui/pendingDeletions'
import { generateId } from '../../../../shared/generateId'
import type { FestView } from '../../../application/programme/FestView'
import { festRefusalMessage } from '../../../application/programme/festRefusals'
import { MAX_ENTRY_COUNT } from '../../../domain/model/Entry'
import { entriesView, type LatestEntry, type QueuedEntryCommand } from '../../../application/entries/entriesView'

const EMPTY_GROUP = 'Ajoute au moins une personne.'
const GONE = "Cette saisie n'existe plus."

interface EntryDeletion { kind: 'entry'; id: string }

/** The row of the latest entries being corrected: kept across renders so its values and focus survive a new state. */
interface Editing {
  id: string
  row: HTMLLIElement
  adults: DsStepper
  children: DsStepper
  hint: HTMLElement
  save: HTMLButtonElement
}

let nextId = 0

function stepper(label: string, value: number): DsStepper {
  const s = document.createElement('ds-stepper')
  s.setAttribute('label', label)
  s.setAttribute('min', '0')
  s.setAttribute('max', String(MAX_ENTRY_COUNT))
  s.setAttribute('value', String(value))
  return s
}

/** A permanent polite live region, filled only when the group counts nobody. */
function hintRegion(className: string): HTMLElement {
  const hint = el('p', className)
  hint.id = `entry-counter-hint-${nextId++}`
  hint.setAttribute('aria-live', 'polite')
  return hint
}

function plainButton(label: string, variant: string, run: () => void, key?: string, ariaLabel?: string): HTMLButtonElement {
  const b = el('button', `ds-button ds-button--${variant}`, label)
  b.type = 'button'
  if (key) b.dataset.key = key
  if (ariaLabel) b.setAttribute('aria-label', ariaLabel)
  b.addEventListener('click', run)
  return b
}

/** Keeps a button focusable when the group counts nobody: `aria-disabled` + the hint, never the native `disabled`. */
function setAvailable(button: HTMLButtonElement, hint: HTMLElement, available: boolean): void {
  if (available) button.removeAttribute('aria-disabled')
  else button.setAttribute('aria-disabled', 'true')
  const text = available ? '' : EMPTY_GROUP
  if (hint.textContent !== text) hint.textContent = text
}

const increase = (s: DsStepper): HTMLButtonElement | null =>
  s.querySelector<HTMLButtonElement>(`button[aria-label="Augmenter ${s.getAttribute('label') ?? ''}"]`)

/**
 * The single entry counter shared by the whole entrance (« Entrées » pane): the totals, a group of
 * adults and children validated with the click time (« Annuler » in the toast), and the 3 latest
 * entries of the entrance, each correctable or deletable. Entries still in this device's offline
 * queue count at once (« à envoyer »).
 *
 * A refused `RecordEntry` is told by the page wiring (the connection reports every refused queued
 * command); a refused `CorrectEntry` or undo by this counter; a refused deletion by `PendingDeletions`.
 */
export class EntryCounter extends HTMLElement {
  send: (action: string, payload: unknown) => Promise<unknown> = () => Promise.reject(new Error('not connected'))
  /** Injectable for tests; defaults to the shell's toaster. */
  toast: (options: ToastOptions) => void = shellToast
  /** The offline queue (`ws.pendingCommands()`), read on every render. */
  pendingCommands: () => readonly QueuedEntryCommand[] = () => []
  /** Click time, ms since the epoch. */
  now: () => number = () => Date.now()

  private currentView: FestView = { activities: [], entries: [] }
  private readonly figures = el('dl', 'ds-figures')
  private readonly adultsStepper = stepper('Adultes', 1)
  private readonly childrenStepper = stepper('Enfants', 0)
  private readonly hint = hintRegion('ds-card__meta')
  private readonly validateButton = plainButton('', 'primary ds-button--block', () => this.record())
  private readonly form = el('div', 'ds-card', el('div', 'ds-card__actions', this.adultsStepper, this.childrenStepper), this.hint, this.validateButton)
  private readonly latest = el('div')
  private readonly latestSection = el('section', 'ds-section')
  private isLoading = false
  private editing: Editing | null = null
  private built = false

  private readonly deletions = new PendingDeletions<EntryDeletion>({
    send: (action, payload) => this.send(action, payload),
    toast: o => this.toast(o),
    changed: () => this.update(),
    command: item => ({ action: 'DeleteEntry', payload: { entryId: item.id } }),
    refusal: festRefusalMessage,
  })

  constructor() {
    super()
    this.validateButton.setAttribute('aria-describedby', this.hint.id)
    this.form.addEventListener('change', () => this.syncForm())
    this.syncForm()
  }

  get view(): FestView { return this.currentView }
  set view(view: FestView) {
    this.currentView = view
    this.update()
  }

  /**
   * True before the first state: the totals and « Aucune saisie » would be false, so they are hidden.
   * The form and the entries « à envoyer » stay usable.
   */
  get loading(): boolean { return this.isLoading }
  set loading(loading: boolean) {
    this.isLoading = loading
    this.update()
  }

  /** Renders again with the current offline queue (after a connection change or a refusal). */
  refresh(): void {
    this.update()
  }

  private readonly onPageHide = (): void => this.deletions.commitAll()

  connectedCallback(): void {
    if (!this.built) {
      this.built = true
      this.classList.add('ds-sections')
      const heading = el('h2', undefined, 'Dernières saisies')
      heading.id = `entry-counter-latest-${nextId++}`
      this.latestSection.setAttribute('aria-labelledby', heading.id)
      this.latestSection.append(heading, this.latest)
      this.replaceChildren(el('div', 'ds-stack', this.figures, this.form), this.latestSection)
    }
    // Leaving the page must not silently cancel a deletion still waiting for its toast.
    window.addEventListener('pagehide', this.onPageHide)
    this.update()
  }

  disconnectedCallback(): void {
    window.removeEventListener('pagehide', this.onPageHide)
  }

  private get groupSize(): number {
    return this.adultsStepper.value + this.childrenStepper.value
  }

  private syncForm(): void {
    const n = this.groupSize
    this.validateButton.textContent = `Valider l'entrée : ${n} pers.`
    setAvailable(this.validateButton, this.hint, n > 0)
  }

  private update(): void {
    const view = entriesView(this.currentView.entries, this.pendingCommands(), this.deletions.hidden('entry'), this.editing?.id ?? null)
    this.figures.replaceChildren(
      ...([['Total', view.total], ['Adultes', view.adults], ['Enfants', view.children]] as const).map(([label, value]) =>
        el('div', 'ds-figures__item', el('dt', 'ds-figures__label', label), el('dd', 'ds-figures__value', String(value)))))
    this.figures.hidden = this.isLoading
    const hadFocus = this.latest.contains(document.activeElement)
    this.latestSection.hidden = this.isLoading && view.latest.length === 0
    this.renderLatest(view.latest)
    // Nothing left to focus in a hidden section: the form takes the focus, as after recording an entry.
    if (hadFocus && this.latestSection.hidden) increase(this.adultsStepper)?.focus()
  }

  private renderLatest(latest: readonly LatestEntry[]): void {
    // The entry being corrected stays listed while it exists: closed, and said, only once it is gone.
    if (this.editing && !latest.some(e => e.id === this.editing!.id)) {
      this.editing = null
      // Waits: replacing an open « Annuler » would send its deletion.
      this.toast({ message: GONE, waitForAction: true })
    }
    const active = document.activeElement
    replaceKeepingFocus(this.latest, latest.length === 0
      ? (this.isLoading ? [] : [el('p', undefined, "Aucune saisie pour l'instant.")])
      : [el('ul', 'ds-list', ...latest.map(e => this.editing?.id === e.id ? this.editing.row : this.row(e)))])
    // A stepper button of the row being edited has no key: moved with its row, it keeps the focus.
    if (active instanceof HTMLElement && active !== document.activeElement && active.isConnected && this.latest.contains(active)) active.focus()
  }

  private row(entry: LatestEntry): HTMLLIElement {
    // Time and group: several groups may enter in the same minute (WCAG 2.4.6).
    const name = `${entry.time} (${entry.label})`
    const item = el('div', 'ds-list__item ds-list__item--line', parts('ds-list__title', entry.time, entry.label))
    if (entry.queued) item.append(el('span', 'ds-list__meta', 'à envoyer'))
    return el('li', undefined, item, el('div', 'ds-list__actions',
      plainButton('Modifier', 'ghost', () => this.openEdit(entry), `edit:${entry.id}`, `Modifier la saisie de ${name}`),
      plainButton('Supprimer', 'ghost', () => this.deletions.request({ kind: 'entry', id: entry.id }, 'Saisie supprimée', `Saisie de ${name} non supprimée`),
        `delete:${entry.id}`, `Supprimer la saisie de ${name}`)))
  }

  private record(): void {
    if (this.validateButton.getAttribute('aria-disabled') === 'true') return
    const adults = this.adultsStepper.value
    const children = this.childrenStepper.value
    const entryId = generateId()
    // A refusal is told once, by the page wiring (the connection reports every refused queued command).
    this.send('RecordEntry', { entryId, adults, children, recordedAt: this.now() }).then(() => this.update(), () => this.update())
    this.adultsStepper.value = 1
    this.childrenStepper.value = 0
    this.syncForm()
    // The queue is written synchronously by `send`: the entry counts at once, even offline.
    this.update()
    increase(this.adultsStepper)?.focus()
    this.toast({
      message: `Entrée enregistrée : ${adults + children} pers.`,
      actionLabel: 'Annuler',
      onAction: () => this.sendAndTell('DeleteEntry', { entryId }),
    })
  }

  private sendAndTell(action: string, payload: unknown): void {
    this.send(action, payload).catch(err => {
      this.update()
      const message = festRefusalMessage(err)
      // Waits: this answer comes late, maybe while the « Annuler » of a deletion is open.
      if (message !== null) this.toast({ message, waitForAction: true })
    })
    this.update()
  }

  private openEdit(entry: LatestEntry): void {
    // Named apart from the form's steppers: the page never has two « Augmenter Adultes ».
    const adults = stepper(`Adultes (saisie de ${entry.time})`, entry.adults)
    const children = stepper(`Enfants (saisie de ${entry.time})`, entry.children)
    const hint = hintRegion('ds-list__meta')
    const save = plainButton('Enregistrer', 'primary', () => this.saveEdit())
    save.setAttribute('aria-describedby', hint.id)
    const row = el('li', undefined, el('div', 'ds-list__item',
      parts('ds-list__title', `Saisie de ${entry.time}`, entry.label),
      adults, children, hint,
      el('div', 'ds-actions', save, plainButton('Annuler', 'secondary', () => this.closeEdit(entry.id)))))
    const editing: Editing = { id: entry.id, row, adults, children, hint, save }
    row.addEventListener('change', () => setAvailable(save, hint, adults.value + children.value > 0))
    this.editing = editing
    this.update()
    increase(adults)?.focus()
  }

  private saveEdit(): void {
    const editing = this.editing
    if (!editing || editing.save.getAttribute('aria-disabled') === 'true') return
    this.sendAndTell('CorrectEntry', { entryId: editing.id, adults: editing.adults.value, children: editing.children.value })
    this.closeEdit(editing.id)
  }

  private closeEdit(id: string): void {
    this.editing = null
    this.update()
    this.latest.querySelector<HTMLElement>(`[data-key="edit:${id}"]`)?.focus()
  }
}

customElements.define('entry-counter', EntryCounter)

declare global {
  interface HTMLElementTagNameMap {
    'entry-counter': EntryCounter
  }
}
