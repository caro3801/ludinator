import type { CrewView } from '../../../application/planning/CrewView'
import type { PlanningFilters } from '../../../application/planning/filters'
import { shortDayLabel } from '../../../application/planning/format'
import { postsView, type PostRows, type SlotRow } from '../../../application/planning/postsView'
import { el } from '../../../../shared/ui/dom'

const NO_FILTERS: PlanningFilters = { days: new Set(), todoOnly: false, search: '' }

/** One block per post: header button (opens the post; a static row when read-only), one row per slot, « + Nouveau poste ». */
export class PostsViewList extends HTMLElement {
  private currentView: CrewView | null = null
  private currentFilters: PlanningFilters = NO_FILTERS
  private isReadonly = false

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

  /** View, filters and mode at once: a single render per state update. */
  setState({ view, filters, readonly }: { view: CrewView; filters: PlanningFilters; readonly: boolean }): void {
    this.currentView = view
    this.currentFilters = filters
    this.isReadonly = readonly
    this.render()
  }

  connectedCallback(): void {
    this.classList.add('ds-stack')
    this.render()
  }

  private render(): void {
    if (!this.isConnected || !this.currentView) return
    const blocks = postsView(this.currentView, this.currentFilters)
    const children: Node[] = []
    if (blocks.length === 0) {
      children.push(el('p', undefined,
        this.currentView.posts.length === 0 ? "Aucun poste pour l'instant." : 'Aucun créneau ne correspond aux filtres.'))
    }
    for (const block of blocks) children.push(this.postBlock(block))
    if (!this.isReadonly) children.push(this.addList())
    // The list is rebuilt on every state broadcast: give the focus back to the same stable key.
    const active = document.activeElement
    const focusKey = active instanceof HTMLElement && this.contains(active) ? active.dataset.key : undefined
    this.replaceChildren(...children)
    if (focusKey) this.byKey(focusKey)?.focus()
  }

  /** The current element carrying this `data-key` (`post:<id>`, `assign:<slotId>`, `add-post`). */
  byKey(key: string): HTMLElement | null {
    return [...this.querySelectorAll<HTMLElement>('[data-key]')].find(e => e.dataset.key === key) ?? null
  }

  private emitOpenPost(postId: string | null): void {
    this.dispatchEvent(new CustomEvent('open-post', { detail: { postId }, bubbles: true }))
  }

  private postBlock({ post, slots }: PostRows): HTMLElement {
    const title = [el('span', 'ds-list__title', post.name), el('span', 'ds-list__meta', `min ${post.min}`)]
    const items: HTMLElement[] = [el('li', undefined, this.isReadonly ? el('div', 'ds-list__item', ...title) : this.openButton(post.id, title))]
    if (slots.length === 0) items.push(el('li', undefined, el('div', 'ds-list__item', 'Aucun créneau')))
    for (const slot of slots) items.push(this.slotRow(post.name, slot))
    return el('ul', 'ds-list', ...items)
  }

  private openButton(postId: string, content: HTMLElement[]): HTMLButtonElement {
    const open = el('button', 'ds-list__item ds-list__item--open', ...content)
    open.type = 'button'
    open.dataset.key = `post:${postId}`
    open.addEventListener('click', () => this.emitOpenPost(postId))
    return open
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

  private addList(): HTMLElement {
    const add = el('button', 'ds-list__add', '+ Nouveau poste')
    add.type = 'button'
    add.dataset.key = 'add-post'
    add.addEventListener('click', () => this.emitOpenPost(null))
    return el('ul', 'ds-list', el('li', undefined, add))
  }
}

if (!customElements.get('posts-view-list')) customElements.define('posts-view-list', PostsViewList)

declare global {
  interface HTMLElementTagNameMap {
    'posts-view-list': PostsViewList
  }
}
