import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import type { CrewView } from '../../../application/planning/CrewView'
import type { PlanningFilters } from '../../../application/planning/filters'
import { el, shellToast } from './dom'
import { FILTERS_CHANGE, type PlanningFiltersBar } from './PlanningFiltersBar'
import './PlanningFiltersBar'
import type { PostsViewList } from './PostsViewList'
import './PostsViewList'

type Section = 'planning' | 'stats'
type PlanningVue = 'posts' | 'volunteers' | 'deroule'

function segmented(label: string, value: string, options: ReadonlyArray<[string, string]>): HTMLElement {
  const seg = el('ds-segmented', undefined, ...options.map(([v, text]) => {
    const b = el('button', undefined, text)
    b.value = v
    return b
  }))
  seg.setAttribute('label', label)
  seg.setAttribute('value', value)
  return seg
}

/**
 * Crew planning screen: « Crew » sub-tabs (Planning / Statistiques), the « Vue » switch
 * (Postes / Bénévoles / Déroulé), the shared filters and the active view.
 * Emits `open-post` ({ postId | null }), `open-volunteer` ({ volunteerId | null }) and
 * `assign` ({ slotId }); nothing here sends a command yet.
 */
export class CrewPlanningScreen extends HTMLElement {
  private currentView: CrewView | null = null
  private isReadonly = false
  private section: Section = 'planning'
  private vue: PlanningVue = 'posts'
  private days: ReadonlySet<string> = new Set()
  private todoOverride: boolean | null = null
  private search = ''

  private planningPane?: HTMLElement
  private statsPane?: HTMLElement
  private noticeSlot?: HTMLElement
  private bar?: PlanningFiltersBar
  private postsList?: PostsViewList
  private vuePane?: HTMLElement

  send: (action: string, payload: unknown) => Promise<unknown> = () => Promise.reject(new Error('not connected'))
  /** Injectable for tests; defaults to the shell's toaster. */
  toast: (options: ToastOptions) => void = shellToast

  set view(view: CrewView) {
    this.currentView = view
    this.update()
  }

  set readonly(readonly: boolean) {
    this.isReadonly = readonly
    this.update()
  }

  private get filters(): PlanningFilters {
    return { days: this.days, todoOnly: this.todoOverride ?? !this.isReadonly, search: this.search }
  }

  connectedCallback(): void {
    if (!this.planningPane) this.build()
    this.update()
  }

  private build(): void {
    const crew = segmented('Crew', this.section, [['planning', 'Planning'], ['stats', 'Statistiques']])
    crew.addEventListener('change', e => {
      this.section = (e as CustomEvent<{ value: Section }>).detail.value
      this.showSection()
    })
    const vue = segmented('Vue', this.vue, [['posts', 'Postes'], ['volunteers', 'Bénévoles'], ['deroule', 'Déroulé']])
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
    })
    this.postsList = document.createElement('posts-view-list')
    this.postsList.toast = o => this.toast(o)
    this.vuePane = el('div')

    this.planningPane = el('div', undefined, vue, this.noticeSlot, this.bar, this.vuePane)
    this.statsPane = el('div')
    this.replaceChildren(crew, this.planningPane, this.statsPane)
    this.showSection()
    this.showVue()
  }

  private showSection(): void {
    if (!this.planningPane || !this.statsPane) return
    this.planningPane.hidden = this.section !== 'planning'
    this.statsPane.hidden = this.section !== 'stats'
  }

  /** « Bénévoles » and « Déroulé » are empty containers until their own tasks fill them. */
  private showVue(): void {
    if (!this.vuePane || !this.postsList || !this.bar) return
    this.vuePane.replaceChildren(this.vue === 'posts' ? this.postsList : el('div'))
  }

  private update(): void {
    const view = this.currentView
    if (!view || !this.bar || !this.postsList || !this.noticeSlot) return
    const filters = this.filters
    this.bar.view = view
    this.bar.filters = filters
    this.postsList.readonly = this.isReadonly
    this.postsList.filters = filters
    this.postsList.view = view
    this.noticeSlot.replaceChildren(...(view.editionDays.length === 0 && !this.isReadonly ? [this.daysNotice()] : []))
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
