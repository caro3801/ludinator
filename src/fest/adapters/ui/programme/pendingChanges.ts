import type { PendingChange } from '../../../application/programme/programmeView'
import type { FestView } from '../../../application/programme/FestView'
import type { QueuedCommand } from './pendingRegistrations'

export type { PendingChange }

const str = (raw: Record<string, unknown>, field: string): string | null => typeof raw[field] === 'string' ? raw[field] as string : null

/** The change a `fest/CancelRegistration` or `fest/UpdateRegistration` payload makes; null when incomplete. */
export function asChange(action: string, payload: unknown): PendingChange | null {
  if (action !== 'CancelRegistration' && action !== 'UpdateRegistration') return null
  if (typeof payload !== 'object' || payload === null) return null
  const raw = payload as Record<string, unknown>
  const registrationId = str(raw, 'registrationId')
  if (registrationId === null || str(raw, 'activityId') === null || str(raw, 'slotId') === null) return null
  if (action === 'CancelRegistration') return { kind: 'cancel', registrationId }
  const personName = str(raw, 'personName')
  return personName === null ? null : { kind: 'update', registrationId, personName }
}

/** The `fest/CancelRegistration` and `fest/UpdateRegistration` commands of the offline queue, oldest first. */
export function queuedChanges(commands: ReadonlyArray<QueuedCommand>): PendingChange[] {
  return commands
    .filter(c => c.module === 'fest' && (c.action === 'CancelRegistration' || c.action === 'UpdateRegistration'))
    .map(c => asChange(c.action, c.payload))
    .filter((c): c is PendingChange => c !== null)
}

const sameChange = (a: PendingChange, b: PendingChange): boolean =>
  a.kind === b.kind && a.registrationId === b.registrationId
  && (a.kind === 'cancel' || (b.kind === 'update' && a.personName === b.personName))

/**
 * Cancellations and corrections of this device, between the click and the projected state:
 * the queued ones (read again on every connection change and every state, so also found after a reload)
 * plus those sent from this screen until their outcome. An acknowledged one, or one that left the queue
 * (also after a reload), stays until the next state (the ack arrives before the state: no flicker of the
 * old row) — unless the last state already has it
 * (a replay acknowledged as a duplicate after a lost ack: no state follows); a refused one goes at once.
 */
export class PendingChanges {
  private queued: PendingChange[] = []
  /** Seen in the queue, then gone from it (acknowledged, or refused: `rejected` drops it) before the next state. */
  private leftQueue: PendingChange[] = []
  private readonly sent = new Set<PendingChange>()
  private readonly acked = new Set<PendingChange>()
  /** Name of each registration of the last state (null: erased); null before any state. */
  private names: ReadonlyMap<string, string | null> | null = null

  /** A change just sent from this screen. */
  track(change: PendingChange): void {
    this.sent.add(change)
  }

  /** The server accepted it: the next state has it. */
  acknowledged(change: PendingChange): void {
    if (this.sent.delete(change) && !this.inLastView(change)) this.acked.add(change)
  }

  private inLastView(change: PendingChange): boolean {
    if (this.names === null) return false
    if (change.kind === 'cancel') return !this.names.has(change.registrationId)
    return this.names.get(change.registrationId) === change.personName
  }

  /** Whether this change was sent from this screen and waits for its outcome (its promise will tell it). */
  isSent(change: PendingChange): boolean {
    return [...this.sent].some(c => sameChange(c, change))
  }

  /** The server refused it: its row is back to normal at once. */
  rejected(change: PendingChange): void {
    for (const c of [...this.sent]) if (sameChange(c, change)) this.sent.delete(c)
    for (const c of [...this.acked]) if (sameChange(c, change)) this.acked.delete(c)
    this.leftQueue = this.leftQueue.filter(c => !sameChange(c, change))
  }

  /** The offline queue: a change that leaves it stays until the next state, like an acknowledged one. */
  setQueue(commands: ReadonlyArray<QueuedCommand>): void {
    const next = queuedChanges(commands)
    for (const c of this.queued) {
      if (!next.some(n => sameChange(n, c)) && !this.inLastView(c)) this.leftQueue.push(c)
    }
    this.queued = next
  }

  /** A new projected state: the acknowledged changes are in it. */
  setView(view: FestView): void {
    const names = new Map<string, string | null>()
    for (const activity of view.activities) {
      for (const slot of activity.slots) for (const r of slot.registrations) names.set(r.id, r.personName)
    }
    this.names = names
    this.acked.clear()
    this.leftQueue = []
  }

  /** The changes to show, oldest first, each kind once per registration (the latest one). */
  rows(): PendingChange[] {
    const rows = new Map<string, PendingChange>()
    for (const c of [...this.leftQueue, ...this.queued, ...this.acked, ...this.sent]) {
      const key = `${c.kind}:${c.registrationId}`
      rows.delete(key)
      rows.set(key, c)
    }
    return [...rows.values()]
  }
}
