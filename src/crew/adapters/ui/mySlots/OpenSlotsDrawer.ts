import type { OpenSlot } from '../../../application/mySlots/openSlots'
import { capitalize } from '../../../application/planning/format'
import { el, section } from '../../../../shared/ui/dom'
import { guardedButton, replaceKeepingFocus } from '../../../../shared/ui/guardedButton'

/**
 * Content of the « Créneaux à pourvoir » drawer: one section of open slots per day (the caller sorts them).
 * Pure UI: `onTake(slotId)` does the work; buttons are unavailable (aria-disabled, still focusable) while
 * one take is in flight and offline. Keyboard focus survives every re-render (`data-key`).
 */
export class OpenSlotsDrawer extends HTMLElement {
  onTake: (slotId: string) => Promise<unknown> | void = () => {}

  private rows: readonly OpenSlot[] = []
  private isOnline = true
  private busy = false

  set slots(rows: readonly OpenSlot[]) {
    this.rows = rows
    this.render()
  }

  set online(online: boolean) {
    this.isOnline = online
    this.render()
  }

  connectedCallback(): void {
    this.classList.add('ds-sections', 'ds-sections--nested')
    this.render()
  }

  private render(): void {
    if (!this.isConnected) return
    if (this.rows.length === 0) {
      replaceKeepingFocus(this, [el('p', undefined, 'Tous les créneaux sont complets.')])
      return
    }
    const days = [...new Set(this.rows.map(r => r.day))]
    replaceKeepingFocus(this, days.map((day, i) => section(`open-slots-day-${i}`,
      el('h3', undefined, capitalize(day)),
      el('ul', 'ds-list', ...this.rows.filter(r => r.day === day).map(row => this.row(row))))))
  }

  private row(row: OpenSlot): HTMLElement {
    const title = `${row.postName} ${row.startTime}–${row.endTime}`
    const button = guardedButton('Je prends', 'secondary', this.isOnline && !this.busy, () => this.take(row.slotId))
    button.dataset.key = `take:${row.slotId}`
    button.setAttribute('aria-label', `Je prends ${row.postName} ${row.day} ${row.startTime}–${row.endTime}`)
    const meta = [row.location, `il manque ${row.missing}`].filter(Boolean).join(' · ')
    return el('li', undefined,
      el('div', 'ds-list__item', el('span', 'ds-list__title', title), el('span', 'ds-list__meta', meta)),
      el('div', 'ds-list__actions', button))
  }

  private take(slotId: string): void {
    if (this.busy) return
    this.busy = true
    this.render()
    const done = () => { this.busy = false; this.render() }
    Promise.resolve(this.onTake(slotId)).then(done, done)
  }
}

if (!customElements.get('open-slots-drawer')) customElements.define('open-slots-drawer', OpenSlotsDrawer)

declare global {
  interface HTMLElementTagNameMap {
    'open-slots-drawer': OpenSlotsDrawer
  }
}
