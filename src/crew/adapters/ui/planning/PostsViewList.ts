import type { CrewView } from '../../../application/planning/CrewView'
import { onlyFilledSlotsHidden, type PlanningFilters } from '../../../application/planning/filters'
import { shortDayLabel } from '../../../application/planning/format'
import { postSummary, postsView, type PostRows, type SlotRow } from '../../../application/planning/postsView'
import type { PostSort } from '../../../application/planning/sorting'
import { el } from '../../../../shared/ui/dom'
import { allFilled, noResult } from './noResult'

const NO_FILTERS: PlanningFilters = { days: new Set(), todoOnly: false, search: '' }

/** A valid, unique HTML id per post: every other character, `_` included, becomes `_<hex>_`. */
const titleId = (postId: string): string =>
  `post-title-${postId.replace(/[^A-Za-z0-9-]/g, c => `_${c.charCodeAt(0).toString(16)}_`)}`

/** One section per post: its name, its summary and « Modifier » (absent when read-only), then one row per slot. */
export class PostsViewList extends HTMLElement {
  private currentView: CrewView | null = null
  private currentFilters: PlanningFilters = NO_FILTERS
  private isReadonly = false
  private sort: PostSort = 'name'

  set view(view: CrewView) {
    this.currentView = view
    this.render()
  }

  set filters(filters: PlanningFilters) {
    this.currentFilters = filters
    this.render()
  }

  set readonly(readonly: boolean) {
    this.isReadonly = readonly
    this.render()
  }

  /** View, filters, mode and order at once: a single render per state update. */
  setState({ view, filters, readonly, sort }: { view: CrewView; filters: PlanningFilters; readonly: boolean; sort: PostSort }): void {
    this.currentView = view
    this.currentFilters = filters
    this.isReadonly = readonly
    this.sort = sort
    this.render()
  }

  connectedCallback(): void {
    this.classList.add('ds-sections', 'ds-sections--nested')
    this.render()
  }

  private render(): void {
    if (!this.isConnected || !this.currentView) return
    const blocks = postsView(this.currentView, this.currentFilters, this.sort)
    const children: Node[] = []
    if (onlyFilledSlotsHidden(this.currentView, this.currentFilters)) {
      // Above the posts without slot, which stay listed.
      children.push(allFilled('Voir tous les postes'))
    } else if (blocks.length === 0) {
      children.push(this.currentView.posts.length === 0
        ? el('p', undefined, "Aucun poste pour l'instant.")
        : noResult('Aucun créneau ne correspond aux filtres.', 'Effacer les filtres'))
    }
    for (const block of blocks) children.push(this.postBlock(block))
    // The list is rebuilt on every state broadcast: give the focus back to the same stable key.
    const active = document.activeElement
    const focusKey = active instanceof HTMLElement && this.contains(active) ? active.dataset.key : undefined
    this.replaceChildren(...children)
    if (focusKey) this.byKey(focusKey)?.focus()
  }

  /** The current element carrying this `data-key` (`post:<id>`, `assign:<slotId>`, `clear-filters`). */
  byKey(key: string): HTMLElement | null {
    return [...this.querySelectorAll<HTMLElement>('[data-key]')].find(e => e.dataset.key === key) ?? null
  }

  private postBlock(row: PostRows): HTMLElement {
    const { post, slots } = row
    const title = el('h3', undefined, post.name)
    title.id = titleId(post.id)
    const header = el('div', 'ds-section__header',
      el('div', 'ds-section__heading', title, el('span', 'ds-section__meta', postSummary(row))))
    if (!this.isReadonly) header.append(el('div', 'ds-section__actions', this.editButton(post)))
    const items = slots.length === 0
      ? [el('li', undefined, el('div', 'ds-list__item', 'Aucun créneau'))]
      : slots.map(slot => this.slotRow(post.name, slot))
    const section = el('section', 'ds-section', header, el('ul', 'ds-list', ...items))
    section.setAttribute('aria-labelledby', title.id)
    return section
  }

  private editButton(post: PostRows['post']): HTMLButtonElement {
    const edit = el('button', 'ds-button ds-button--secondary', 'Modifier')
    edit.type = 'button'
    edit.dataset.key = `post:${post.id}`
    edit.setAttribute('aria-label', `Modifier ${post.name}`)
    edit.addEventListener('click', () =>
      this.dispatchEvent(new CustomEvent('open-post', { detail: { postId: post.id }, bubbles: true })))
    return edit
  }

  private slotRow(postName: string, slot: SlotRow): HTMLElement {
    const hours = `${slot.startTime}–${slot.endTime}`
    const meta = [shortDayLabel(slot.day), slot.names.join(', ')].filter(Boolean).join(' · ')
    const info = el('div', 'ds-list__item',
      el('span', 'ds-list__title', hours), el('span', 'ds-list__meta', meta))
    const status = document.createElement('ds-status')
    const { assigned, min, conflict, complete } = slot.status
    status.setAttribute('tone', conflict ? 'danger' : complete ? 'success' : 'warning')
    status.append(el('span', undefined, conflict ? 'Conflit' : `${assigned} / ${min}`))
    const children: Node[] = [info, status]
    if (!this.isReadonly) {
      const assign = el('button', 'ds-button ds-button--secondary', '+ Affecter')
      assign.type = 'button'
      assign.dataset.key = `assign:${slot.slotId}`
      assign.setAttribute('aria-label', `Affecter sur ${postName} ${slot.day} ${hours}`)
      assign.addEventListener('click', () =>
        this.dispatchEvent(new CustomEvent('assign', { detail: { slotId: slot.slotId }, bubbles: true })))
      children.push(assign)
    }
    return el('li', undefined, ...children)
  }
}

if (!customElements.get('posts-view-list')) customElements.define('posts-view-list', PostsViewList)

declare global {
  interface HTMLElementTagNameMap {
    'posts-view-list': PostsViewList
  }
}
