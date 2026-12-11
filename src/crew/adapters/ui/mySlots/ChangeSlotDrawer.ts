import type { OpenSlot } from '../../../application/mySlots/openSlots'
import { el } from '../planning/dom'

/**
 * Content of the « Changer » drawer: the slots the volunteer could move to (computed by the caller).
 * Pure UI: `onPick(toSlotId)` does the work; a row's button is disabled while its pick is in flight
 * and whenever the app is offline.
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
      this.replaceChildren(el('p', undefined, "Aucun créneau à pourvoir sans chevauchement pour l'instant"))
      return
    }
    this.replaceChildren(el('ul', 'ds-list', ...this.rows.map(row => {
      const button = el('button', 'ds-button ds-button--secondary', 'Je prends celui-ci')
      button.type = 'button'
      button.dataset.key = `move:${row.slotId}`
      button.disabled = !this.isOnline || this.busy
      button.addEventListener('click', () => this.pick(row.slotId))
      return el('li', undefined,
        el('div', 'ds-list__item',
          el('span', 'ds-list__title', `${row.day} · ${row.postName} ${row.startTime}–${row.endTime}`),
          el('span', 'ds-list__meta', `il manque ${row.missing}`)),
        el('div', 'ds-list__actions', button))
    })))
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
