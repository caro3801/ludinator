import type { OpenSlot } from '../../../application/mySlots/openSlots'
import { capitalize } from '../../../application/planning/format'
import { el, parts } from '../../../../shared/ui/dom'
import { guardedButton, replaceKeepingFocus } from '../../../../shared/ui/guardedButton'

/**
 * Content of the « Changer » drawer: the slots the volunteer could move to (computed by the caller).
 * Pure UI: `onPick(toSlotId)` does the work; the buttons are unavailable (aria-disabled, still
 * focusable) while a pick is in flight and whenever the app is offline. Keyboard focus survives every
 * re-render (`data-key`).
 */
export class ChangeSlotDrawer extends HTMLElement {
  onPick: (toSlotId: string) => Promise<unknown> | void = () => {}

  private rows: readonly OpenSlot[] = []
  private isOnline = true
  private busy = false

  set candidates(rows: readonly OpenSlot[]) {
    this.rows = rows
    this.render()
  }

  set online(online: boolean) {
    this.isOnline = online
    this.render()
  }

  connectedCallback(): void {
    this.render()
  }

  private render(): void {
    if (!this.isConnected) return
    if (this.rows.length === 0) {
      replaceKeepingFocus(this, [el('p', undefined, "Aucun créneau à pourvoir sans chevauchement pour l'instant")])
      return
    }
    replaceKeepingFocus(this, [el('ul', 'ds-list', ...this.rows.map(row => {
      const button = guardedButton('Je prends celui-ci', 'secondary', this.isOnline && !this.busy, () => this.pick(row.slotId))
      button.dataset.key = `move:${row.slotId}`
      return el('li', undefined,
        el('div', 'ds-list__item ds-list__item--line',
          parts('ds-list__title', capitalize(row.day), row.postName, `${row.startTime}–${row.endTime}`),
          el('span', 'ds-list__meta', `il manque ${row.missing}`)),
        el('div', 'ds-list__actions', button))
    }))])
  }

  private pick(toSlotId: string): void {
    if (this.busy) return
    this.busy = true
    this.render()
    const done = () => { this.busy = false; this.render() }
    Promise.resolve(this.onPick(toSlotId)).then(done, done)
  }
}

if (!customElements.get('change-slot-drawer')) customElements.define('change-slot-drawer', ChangeSlotDrawer)

declare global {
  interface HTMLElementTagNameMap {
    'change-slot-drawer': ChangeSlotDrawer
  }
}
