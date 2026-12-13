import type { ToastOptions } from '../../../design-system/components/DsToaster'
import '../../../design-system/components/DsSegmented'
import { el, shellToast } from '../../../shared/ui/dom'
import type { FestView } from '../../application/programme/FestView'
import { parseFestSection, type FestSection } from '../../domain/festSection'
import type { FestViewStore } from '../../ports/FestViewStore'
import { LocalStorageFestViewStore } from '../storage/LocalStorageFestViewStore'

export interface FestScreenUser {
  id: string
  name: string
  role: 'admin' | 'staff'
}

const SECTION_LABELS: Record<FestSection, string> = { programme: 'Programme', entries: 'Entrées', attendance: 'Fréquentation' }
const EMPTY_VIEW: FestView = { activities: [], entryLog: null }

/**
 * Fest screen: the « Fest » sections (Programme / Entrées / Fréquentation), the last one chosen being
 * remembered per device. The Programme pane is filled by the programme screen; the legacy counter and
 * chart are mounted by the page wiring in `entriesPane` and `attendancePane`.
 * Emits `section-change` ({ section }).
 */
export class FestScreen extends HTMLElement {
  readonly programmePane: HTMLElement = el('div')
  readonly entriesPane: HTMLElement = el('div')
  readonly attendancePane: HTMLElement = el('div')

  private currentView: FestView = EMPTY_VIEW
  private days: readonly string[] = []
  private currentUser: FestScreenUser | null = null
  private pending: ReadonlyArray<unknown> = []
  private store: FestViewStore | null = null
  private section: FestSection | null = null
  private segmentedControl?: HTMLElement

  send: (action: string, payload: unknown) => Promise<unknown> = () => Promise.reject(new Error('not connected'))
  /** Injectable for tests; defaults to the shell's toaster. */
  toast: (options: ToastOptions) => void = shellToast

  /** Injectable for tests; defaults to the device's localStorage. */
  set viewStore(store: FestViewStore) {
    this.store = store
    this.section = null
    this.syncSection()
  }

  get view(): FestView { return this.currentView }
  set view(view: FestView) { this.currentView = view }

  get editionDays(): readonly string[] { return this.days }
  set editionDays(days: readonly string[]) { this.days = days }

  get user(): FestScreenUser | null { return this.currentUser }
  set user(user: FestScreenUser) { this.currentUser = user }

  /** Registrations sent and not yet acknowledged (filled by the programme pane, see Programme task). */
  get pendingRegistrations(): ReadonlyArray<unknown> { return this.pending }
  set pendingRegistrations(pending: ReadonlyArray<unknown>) { this.pending = pending }

  connectedCallback(): void {
    if (!this.segmentedControl) this.build()
  }

  private resolveStore(): FestViewStore {
    this.store ??= new LocalStorageFestViewStore()
    return this.store
  }

  private build(): void {
    const segmented = el('ds-segmented', undefined,
      ...(Object.keys(SECTION_LABELS) as FestSection[]).map(value => {
        const button = el('button', undefined, SECTION_LABELS[value])
        button.value = value
        return button
      }))
    segmented.setAttribute('label', 'Fest')
    segmented.addEventListener('change', e => {
      const section = parseFestSection((e as CustomEvent<{ value: string }>).detail.value)
      this.section = section
      this.resolveStore().save(section)
      this.showSection()
      this.dispatchEvent(new CustomEvent('section-change', { detail: { section } }))
    })
    this.segmentedControl = segmented
    this.replaceChildren(el('h1', 'ds-visually-hidden', 'Fest'), segmented, this.programmePane, this.entriesPane, this.attendancePane)
    this.syncSection()
  }

  /** The remembered section, loaded once per store. */
  private syncSection(): void {
    if (!this.segmentedControl) return
    this.section ??= this.resolveStore().load()
    this.showSection()
  }

  private showSection(): void {
    const section = this.section ?? 'programme'
    this.segmentedControl?.setAttribute('value', section)
    this.programmePane.hidden = section !== 'programme'
    this.entriesPane.hidden = section !== 'entries'
    this.attendancePane.hidden = section !== 'attendance'
  }
}

customElements.define('fest-screen', FestScreen)
