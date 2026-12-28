import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import type { CrewView } from '../../../application/planning/CrewView'
import type { PlanningFilters } from '../../../application/planning/filters'
import { withoutPending } from '../../../application/planning/withoutPending'
import type { DsDrawer } from '../../../../design-system/components/DsDrawer'
import '../../../../design-system/components/DsDrawer'
import { findSlot, knownDays } from '../../../application/planning/filters'
import { countAnnouncement, countOf, countTitle } from '../../../application/planning/counts'
import { DEFAULT_SORT, parsePlanningSort, type PlanningSort } from '../../../application/planning/sorting'
import type { PlanningSortStore } from '../../../ports/PlanningSortStore'
import { el, shellToast } from '../../../../shared/ui/dom'
import { PendingDeletions } from './pendingDeletions'
import { ASSIGN_COMPLETE, type AssignDrawer } from './AssignDrawer'
import './AssignDrawer'
import { HEADING_CHANGE, type PostDrawer } from './PostDrawer'
import './PostDrawer'
import { FILTERS_CHANGE, SORT_CHANGE, type PlanningFiltersBar, type PlanningVue } from './PlanningFiltersBar'
import './PlanningFiltersBar'
import { CLEAR_FILTERS } from './noResult'
import type { PostsViewList } from './PostsViewList'
import './PostsViewList'
import type { VolunteersViewList } from './VolunteersViewList'
import './VolunteersViewList'
import { VIEW_VOLUNTEER, type AddVolunteersDrawer } from './AddVolunteersDrawer'
import './AddVolunteersDrawer'
import type { VolunteerDrawer } from './VolunteerDrawer'
import './VolunteerDrawer'
import type { DerouleView } from './DerouleView'
import './DerouleView'
import type { CrewStatsView } from '../CrewStatsView'
import '../CrewStatsView'
import type { MySlotsScreen } from '../mySlots/MySlotsScreen'
import '../mySlots/MySlotsScreen'
import { myVolunteerId } from '../../../application/mySlots/mySlots'

type Section = 'mine' | 'planning' | 'stats'

export interface CrewScreenUser {
  id: string
  name: string
  role: 'admin' | 'staff'
}

const SECTION_LABELS: Record<Section, string> = { mine: 'Mes créneaux', planning: 'Planning', stats: 'Statistiques' }
const NOT_LINKED = 'Compte non relié à un·e bénévole'
const VUE_LABELS: Record<PlanningVue, string> = { posts: 'Postes', volunteers: 'Bénévoles', deroule: 'Déroulé' }

function segmentedButtons(options: ReadonlyArray<[string, string]>): HTMLButtonElement[] {
  return options.map(([v, text]) => {
    const b = el('button', undefined, text)
    b.value = v
    return b
  })
}

function segmented(label: string, value: string, options: ReadonlyArray<[string, string]>): HTMLElement {
  const seg = el('ds-segmented', undefined, ...segmentedButtons(options))
  seg.setAttribute('label', label)
  seg.setAttribute('value', value)
  return seg
}

/**
 * Crew planning screen: « Crew » sub-tabs (Mes créneaux / Planning / Statistiques), the « Vue » switch
 * (Postes / Bénévoles / Déroulé), then one section: title (with its count) and action of the active view,
 * shared filters, view. Until the first state the section is hidden and a status says why.
 * Emits `open-post` ({ postId | null }), `open-volunteer` ({ volunteerId | null }) and
 * `assign` ({ slotId }). `open-post` opens the post drawer and `assign` the assign drawer (admin only); deletions announced by a toast
 * stay hidden until the toast closes (see PendingDeletions).
 */
export class CrewPlanningScreen extends HTMLElement {
  /** « Mes créneaux »: wired by the page (send, sendPresence, online, notify). */
  readonly mySlots: MySlotsScreen = document.createElement('my-slots-screen')
  private currentView: CrewView | null = null
  private currentUser: CrewScreenUser | null = null
  private isReadonly = false
  private section: Section = 'planning'
  private vue: PlanningVue = 'posts'
  private days: ReadonlySet<string> = new Set()
  private todoOverride: boolean | null = null
  private search = ''
  private sort: PlanningSort = DEFAULT_SORT
  private store: PlanningSortStore | null = null
  private isOnline = true

  private crewSegmented?: HTMLElement
  private minePane?: HTMLElement
  private planningPane?: HTMLElement
  private statsPane?: HTMLElement
  private noticeSlot?: HTMLElement
  private bar?: PlanningFiltersBar
  private postsList?: PostsViewList
  private volunteersList?: VolunteersViewList
  private derouleView?: DerouleView
  private statsView?: CrewStatsView
  /** Two permanent live regions: only their text changes. */
  private readonly loadingStatus = el('p')
  private readonly countStatus = el('p', 'ds-visually-hidden')
  private vueSection?: HTMLElement
  private vueTitle?: HTMLElement
  private addPost?: HTMLButtonElement
  private addVolunteers?: HTMLButtonElement
  private vuePane?: HTMLElement
  /** The toolbar and the view under it. */
  private vueBody?: HTMLElement
  private drawer?: DsDrawer
  private postDrawer?: PostDrawer
  private assignDrawer?: AssignDrawer
  private volunteerDrawer?: VolunteerDrawer
  /** Kept with its typed text while closed; it follows every state to find the people it added. */
  private addVolunteersDrawer?: AddVolunteersDrawer
  /** Where the focus goes when the drawer closes: the opener, then each fallback that still exists. */
  private focusKeys: string[] = []
  private readonly deletions = new PendingDeletions({
    send: (action, payload) => this.send(action, payload),
    toast: o => this.toast(o),
    changed: () => this.update(),
  })

  send: (action: string, payload: unknown) => Promise<unknown> = () => Promise.reject(new Error('not connected'))
  /** Injectable for tests; defaults to the shell's toaster. */
  toast: (options: ToastOptions) => void = shellToast

  set view(view: CrewView) {
    this.currentView = view
    this.update()
  }

  /** The signed-in account: staff land on « Mes créneaux », and an admin gets it once linked to a volunteer. */
  set user(user: CrewScreenUser) {
    const first = this.currentUser === null
    this.currentUser = user
    this.mySlots.accountId = user.id
    this.mySlots.userName = user.name
    if (first && user.role === 'staff') this.section = 'mine'
    // Not only in update(): it waits for a view, and the staff must land on « Mes créneaux » before the first state.
    this.syncSections()
    this.update()
  }

  /** « Mes créneaux » is the staff's own screen, and an admin's once linked to a volunteer. */
  private get hasMine(): boolean {
    const user = this.currentUser
    return user !== null && (user.role === 'staff' || (this.currentView !== null && myVolunteerId(this.currentView, user.id) !== null))
  }

  set readonly(readonly: boolean) {
    this.isReadonly = readonly
    this.update()
  }

  /** Set by a reported connection change only: while the page connects, the planning is loading. */
  set online(online: boolean) {
    this.isOnline = online
    if (this.addVolunteersDrawer) this.addVolunteersDrawer.online = online
    if (this.postDrawer) this.postDrawer.online = online
    this.syncLoading()
  }

  /** Remembers the order of the lists; without a store they start by name and nothing is remembered. */
  set sortStore(store: PlanningSortStore) {
    this.store = store
    this.sort = store.load()
    // Not only in update(): it waits for a view, and the menu is there before the first state.
    this.bar?.setState({ sort: this.sort })
    this.update()
  }

  private get filters(): PlanningFilters {
    return { days: this.days, todoOnly: this.todoOverride ?? !this.isReadonly, search: this.search }
  }

  private readonly onPageHide = (): void => this.deletions.commitAll()

  connectedCallback(): void {
    this.classList.add('ds-stack')
    if (!this.planningPane) this.build()
    // Leaving the page (link, tab switch to Fest, reload) must not silently cancel a pending deletion.
    window.addEventListener('pagehide', this.onPageHide)
    this.update()
  }

  disconnectedCallback(): void {
    window.removeEventListener('pagehide', this.onPageHide)
  }

  private build(): void {
    this.loadingStatus.setAttribute('role', 'status')
    this.countStatus.setAttribute('role', 'status')
    const crew = segmented('Crew', this.section, Object.entries(SECTION_LABELS))
    this.crewSegmented = crew
    crew.addEventListener('unavailable', () => {
      // Before the first state, nothing says yet that the account has no link.
      if (this.currentView) this.toast({ message: NOT_LINKED, waitForAction: true })
    })
    crew.addEventListener('change', e => {
      this.section = (e as CustomEvent<{ value: Section }>).detail.value
      this.showSection()
    })
    const vue = segmented('Vue', this.vue, Object.entries(VUE_LABELS))
    vue.addEventListener('change', e => {
      this.vue = (e as CustomEvent<{ value: PlanningVue }>).detail.value
      this.showVue()
    })

    this.noticeSlot = el('div')
    this.bar = document.createElement('planning-filters-bar')
    this.bar.addEventListener(FILTERS_CHANGE, e => {
      const next = (e as CustomEvent<PlanningFilters>).detail
      this.days = next.days
      this.todoOverride = next.todoOnly
      this.search = next.search
      this.update()
      this.announceCount()
    })
    this.bar.addEventListener(SORT_CHANGE, e => {
      this.sort = parsePlanningSort({ ...this.sort, [this.vue]: (e as CustomEvent<{ value: string }>).detail.value })
      this.store?.save(this.sort)
      this.update()
    })
    this.postsList = document.createElement('posts-view-list')
    this.postsList.addEventListener('assign', e => {
      if (this.isReadonly) return
      this.openAssign((e as CustomEvent<{ slotId: string }>).detail.slotId)
    })
    this.volunteersList = document.createElement('volunteers-view-list')
    this.volunteersList.addEventListener('open-volunteer', e => {
      if (this.isReadonly) return
      this.openVolunteer((e as CustomEvent<{ volunteerId: string }>).detail.volunteerId)
    })
    this.addVolunteersDrawer = document.createElement('add-volunteers-drawer')
    this.addVolunteersDrawer.send = (action, payload) => this.send(action, payload)
    this.addVolunteersDrawer.toast = o => this.toast(o)
    this.addVolunteersDrawer.online = this.isOnline
    this.addVolunteersDrawer.addEventListener(VIEW_VOLUNTEER, e => {
      if (this.isReadonly) return
      this.openVolunteer((e as CustomEvent<{ volunteerId: string }>).detail.volunteerId)
    })
    this.derouleView = document.createElement('deroule-view')
    this.derouleView.addEventListener('assign', e => {
      if (this.isReadonly) return
      this.openAssign((e as CustomEvent<{ slotId: string }>).detail.slotId)
    })
    this.statsView = document.createElement('crew-stats-view')
    this.vuePane = el('div')

    this.minePane = el('div')
    this.vueSection = this.buildVueSection(this.bar, this.vuePane)
    // The status shares a plain block with the section it replaces: empty, it must not take a gap of the stack.
    this.planningPane = el('div', 'ds-stack', vue, this.noticeSlot, el('div', undefined, this.loadingStatus, this.vueSection))
    this.syncLoading()
    this.statsPane = el('div', undefined, this.statsView)
    // The page's h1: the shell has none, and the « Crew » segmented control only names itself.
    this.replaceChildren(el('h1', 'ds-visually-hidden', 'Crew'), crew, this.minePane, this.planningPane, this.statsPane)
    this.syncSections()
    this.showVue()
  }

  /** The section of the active view, built once: only its title, its buttons' visibility and the view change. */
  private buildVueSection(bar: PlanningFiltersBar, vuePane: HTMLElement): HTMLElement {
    const title = el('h2')
    title.id = 'planning-vue-title'
    this.vueTitle = title
    const add = el('button', 'ds-button ds-button--secondary', '+ Nouveau poste')
    add.type = 'button'
    add.dataset.key = 'add-post'
    add.addEventListener('click', () =>
      add.dispatchEvent(new CustomEvent('open-post', { detail: { postId: null }, bubbles: true })))
    this.addPost = add
    const addVolunteers = el('button', 'ds-button ds-button--secondary', '+ Ajouter des bénévoles')
    addVolunteers.type = 'button'
    addVolunteers.dataset.key = 'add-volunteer'
    addVolunteers.addEventListener('click', () => this.openAddVolunteers())
    this.addVolunteers = addVolunteers
    const header = el('div', 'ds-section__header', el('div', 'ds-section__heading', title), el('div', 'ds-section__actions', add, addVolunteers))
    this.vueBody = el('div', 'ds-stack', bar, vuePane)
    const section = el('section', 'ds-section', header, this.countStatus, this.vueBody)
    section.setAttribute('aria-labelledby', title.id)
    section.addEventListener(CLEAR_FILTERS, () => this.clearFilters())
    // From « + Nouveau poste » (header) and each « Modifier » (posts list).
    section.addEventListener('open-post', e => {
      if (this.isReadonly) return
      this.openPost((e as CustomEvent<{ postId: string | null }>).detail.postId)
    })
    return section
  }

  /** `view`: the state without the pending deletions, null before the first one. */
  private syncVueHeader(view: CrewView | null): void {
    if (!this.vueTitle || !this.addPost || !this.addVolunteers) return
    const count = view && countOf(this.vue, view, this.filters)
    const label = VUE_LABELS[this.vue]
    this.vueTitle.replaceChildren(...(count && this.vue !== 'deroule'
      ? [`${label} `, el('span', 'ds-section__count', countTitle(count))]
      : [label]))
    const editable = !this.isReadonly && this.currentView !== null
    this.addPost.hidden = this.vue !== 'posts' || !editable
    this.addVolunteers.hidden = this.vue !== 'volunteers' || !editable
  }

  /** After a search or filter change only: a state received from someone else must not talk over the user. */
  private announceCount(): void {
    const view = this.currentView && withoutPending(this.currentView, this.deletions)
    const text = view ? countAnnouncement(this.vue, view, this.filters) : ''
    if (this.countStatus.textContent !== text) this.countStatus.textContent = text
  }

  /** Clears what hides everything in the shown view: Bénévoles has the search only, the other filters stay. */
  private clearFilters(): void {
    this.search = ''
    if (this.vue !== 'volunteers') {
      this.days = new Set()
      this.todoOverride = false
    }
    this.update()
    this.announceCount()
    // Not left to update(): a click does not focus the button in every browser.
    this.bar?.focusSearch()
  }

  private onClearButton(): boolean {
    const active = document.activeElement
    return active instanceof HTMLElement && active.dataset.key === CLEAR_FILTERS && this.contains(active)
  }

  /** Before the first state, a status stands for the section; then the planning stays, even offline. */
  private syncLoading(): void {
    if (!this.vueSection) return
    const loading = this.currentView === null
    this.vueSection.hidden = loading
    const text = !loading ? '' : this.isOnline ? 'Chargement…' : "Hors ligne. Les données s'afficheront au retour de la connexion."
    if (this.loadingStatus.textContent !== text) this.loadingStatus.textContent = text
  }

  private showSection(): void {
    if (!this.minePane || !this.planningPane || !this.statsPane) return
    this.minePane.hidden = this.section !== 'mine'
    this.planningPane.hidden = this.section !== 'planning'
    this.statsPane.hidden = this.section !== 'stats'
  }

  /** Keeps « Mes créneaux » in line with the user and view; the selection stays unless it becomes unavailable. */
  private syncSections(): void {
    const crew = this.crewSegmented
    if (!crew) return
    const hasMine = this.hasMine
    if (!hasMine && this.section === 'mine') this.section = 'planning'
    const option = crew.querySelector<HTMLButtonElement>('button[value="mine"]')!
    if (hasMine) option.removeAttribute('aria-disabled')
    else option.setAttribute('aria-disabled', 'true')
    if (!hasMine && this.currentView) option.title = NOT_LINKED
    else option.removeAttribute('title')
    crew.setAttribute('value', this.section)
    // Detached when not offered: an admin without a link has no use for its « not linked » notice.
    if (this.mySlots.isConnected !== hasMine) this.minePane?.replaceChildren(...(hasMine ? [this.mySlots] : []))
    this.showSection()
  }

  private showVue(): void {
    if (!this.vuePane || !this.postsList || !this.volunteersList || !this.derouleView || !this.bar) return
    this.vuePane.replaceChildren(
      this.vue === 'posts' ? this.postsList : this.vue === 'volunteers' ? this.volunteersList : this.derouleView)
    // A list sits close to its toolbar; the posts start with a title, which would look like part of the toolbar.
    this.vueBody?.classList.toggle('ds-stack--tight', this.vue !== 'posts')
    this.bar.setState({ vue: this.vue, sort: this.sort })
    this.syncVueHeader(this.currentView && withoutPending(this.currentView, this.deletions))
    // The count said for the previous view is not true of this one; emptying the region announces nothing.
    this.countStatus.textContent = ''
  }

  private update(): void {
    const raw = this.currentView
    if (!raw || !this.bar || !this.postsList || !this.volunteersList || !this.derouleView || !this.statsView || !this.noticeSlot) return
    this.syncLoading()
    this.syncSections()
    this.mySlots.view = raw
    const view = withoutPending(raw, this.deletions)
    this.days = knownDays(view, this.days)
    this.syncVueHeader(view)
    const filters = this.filters
    // Even closed: a new post may be awaited (it renders, and names the drawer, only when shown).
    if (this.postDrawer) this.postDrawer.view = view
    this.bar.setState({ view, filters, vue: this.vue, sort: this.sort })
    // One render per update; the lists not shown are detached and skip it.
    const state = { view, filters, readonly: this.isReadonly }
    const onClear = this.onClearButton()
    this.postsList.setState({ ...state, sort: this.sort.posts })
    this.volunteersList.setState({ ...state, sort: this.sort.volunteers })
    this.derouleView.setState(state)
    // A row came back in place of the clear button: the focus goes where the button would have sent it.
    if (onClear && !this.onClearButton()) this.bar.focusSearch()
    this.statsView.view = view
    if (this.volunteerDrawer?.isConnected) this.volunteerDrawer.view = view
    // After the list: a completed slot closes the drawer, and focus needs the rebuilt buttons.
    // Even closed: a pending « Annuler » waits for the view holding the assignment (it renders only when shown).
    if (this.assignDrawer) this.assignDrawer.view = view
    this.noticeSlot.replaceChildren(...(view.editionDays.length === 0 && !this.isReadonly ? [this.daysNotice()] : []))
    // Last: a « Voir la fiche » waiting for this state opens the sheet.
    if (this.addVolunteersDrawer) this.addVolunteersDrawer.view = view
  }

  private openPost(postId: string | null): void {
    const raw = this.currentView
    if (!raw || !this.postsList) return
    const drawer = this.ensureDrawer()
    const postDrawer = this.ensurePostDrawer()
    this.addVolunteersDrawer?.forgetAskedSheet()
    this.focusKeys = postId ? [`post:${postId}`, 'add-post'] : ['add-post']
    postDrawer.postId = postId
    postDrawer.view = withoutPending(raw, this.deletions)
    drawer.body.replaceChildren(postDrawer)
    drawer.open(this.byKey(this.focusKeys[0]) ?? undefined)
  }

  private openAssign(slotId: string): void {
    const raw = this.currentView
    if (!raw || !this.postsList) return
    const view = withoutPending(raw, this.deletions)
    const found = findSlot(view, slotId)
    if (!found) return
    const drawer = this.ensureDrawer()
    const assignDrawer = this.ensureAssignDrawer()
    this.addVolunteersDrawer?.forgetAskedSheet()
    this.focusKeys = this.vue === 'deroule'
      ? [`deroule:${slotId}`, 'deroule:first-day', 'deroule:view']
      : [`assign:${slotId}`, `post:${found.post.id}`, 'add-post']
    drawer.body.replaceChildren(assignDrawer)
    assignDrawer.slotId = slotId
    assignDrawer.view = view
    drawer.open(this.byKey(this.focusKeys[0]) ?? undefined)
  }

  private openAddVolunteers(): void {
    if (!this.addVolunteersDrawer) return
    const drawer = this.ensureDrawer()
    this.focusKeys = ['add-volunteer']
    drawer.body.replaceChildren(this.addVolunteersDrawer)
    drawer.setAttribute('heading', 'Ajouter des bénévoles')
    drawer.open(this.addVolunteers)
    this.addVolunteersDrawer.focusName()
  }

  /** From a row, or from the « Voir la fiche » of a toast: then in any view, over an open drawer, or too late. */
  private openVolunteer(volunteerId: string): void {
    const raw = this.currentView
    if (!raw || !this.volunteersList) return
    const view = withoutPending(raw, this.deletions)
    if (!view.volunteers.some(v => v.id === volunteerId)) return
    const drawer = this.ensureDrawer()
    // Closed first: what was being edited is saved on blur, and the drawer is announced again with its new title.
    drawer.close()
    const volunteerDrawer = this.ensureVolunteerDrawer()
    this.addVolunteersDrawer?.forgetAskedSheet()
    // The row and its button exist in Bénévoles only; the other keys are for the other views.
    this.focusKeys = [`volunteer:${volunteerId}`, 'add-volunteer', 'add-post', 'deroule:first-day', 'deroule:view']
    drawer.body.replaceChildren(volunteerDrawer)
    volunteerDrawer.volunteerId = volunteerId
    volunteerDrawer.view = view
    drawer.open(this.byKey(this.focusKeys[0]) ?? undefined)
  }

  /** The current element with this `data-key`, in the section header or the list shown; never a hidden one. */
  private byKey(key: string): HTMLElement | null {
    const found = [this.addPost, this.addVolunteers].find(b => b?.dataset.key === key)
      ?? this.postsList?.byKey(key) ?? this.volunteersList?.byKey(key) ?? this.derouleView?.byKey(key)
    // A list not shown is detached but keeps its last rows.
    return found?.isConnected && !found.closest('[hidden]') ? found : null
  }

  private ensureDrawer(): DsDrawer {
    if (this.drawer) return this.drawer
    const drawer = document.createElement('ds-drawer')
    // The list is rebuilt by every broadcast: the opener the drawer remembers may be gone.
    drawer.addEventListener('close', () => {
      this.postDrawer?.remove()
      this.assignDrawer?.remove()
      this.volunteerDrawer?.remove()
      this.addVolunteersDrawer?.remove()
      this.addVolunteersDrawer?.forgetAskedSheet()
      const target = this.focusKeys.map(k => this.byKey(k)).find(e => e)
      if (target && document.activeElement !== target) target.focus()
    })
    this.append(drawer)
    this.drawer = drawer
    return drawer
  }

  private ensureAssignDrawer(): AssignDrawer {
    if (this.assignDrawer) return this.assignDrawer
    const assignDrawer = document.createElement('assign-drawer')
    assignDrawer.send = (action, payload) => this.send(action, payload)
    assignDrawer.toast = o => this.toast(o)
    assignDrawer.addEventListener(HEADING_CHANGE, e => {
      this.setHeading(e)
    })
    assignDrawer.addEventListener(ASSIGN_COMPLETE, () => this.drawer?.close())
    this.assignDrawer = assignDrawer
    return assignDrawer
  }

  private ensureVolunteerDrawer(): VolunteerDrawer {
    if (this.volunteerDrawer) return this.volunteerDrawer
    const volunteerDrawer = document.createElement('volunteer-drawer')
    volunteerDrawer.send = (action, payload) => this.send(action, payload)
    volunteerDrawer.toast = o => this.toast(o)
    volunteerDrawer.deletions = {
      request: (item, message, refused) => {
        this.deletions.request(item, message, refused)
        this.drawer?.close()
      },
    }
    volunteerDrawer.addEventListener(HEADING_CHANGE, e => {
      this.setHeading(e)
    })
    this.volunteerDrawer = volunteerDrawer
    return volunteerDrawer
  }

  private ensurePostDrawer(): PostDrawer {
    if (this.postDrawer) return this.postDrawer
    const postDrawer = document.createElement('post-drawer')
    postDrawer.send = (action, payload) => this.send(action, payload)
    postDrawer.toast = o => this.toast(o)
    postDrawer.online = this.isOnline
    postDrawer.deletions = {
      request: (item, message, refused) => {
        this.deletions.request(item, message, refused)
        if (item.kind === 'post') this.drawer?.close()
      },
    }
    postDrawer.addEventListener(HEADING_CHANGE, e => {
      this.setHeading(e)
    })
    this.postDrawer = postDrawer
    return postDrawer
  }

  /** Takes the heading of the drawer shown in the ds-drawer only. */
  private setHeading(e: Event): void {
    const source = e.currentTarget as HTMLElement
    if (!this.drawer || !this.drawer.body.contains(source)) return
    this.drawer.setAttribute('heading', (e as CustomEvent<{ heading: string }>).detail.heading)
  }

  private daysNotice(): HTMLElement {
    const title = el('h2', 'ds-notice__title', 'Indique les jours du festival')
    title.id = 'planning-days-notice-title'
    const link = el('a', 'ds-button ds-button--secondary', "Configurer l'édition")
    link.href = '/admin.html#edition'
    const section = el('section', 'ds-notice ds-notice--info',
      title,
      el('p', 'ds-notice__body', 'Ils servent aux horaires de « Mes créneaux ».'),
      el('div', 'ds-notice__actions', link))
    section.setAttribute('aria-labelledby', title.id)
    return section
  }
}

if (!customElements.get('crew-planning-screen')) customElements.define('crew-planning-screen', CrewPlanningScreen)

declare global {
  interface HTMLElementTagNameMap {
    'crew-planning-screen': CrewPlanningScreen
  }
}
