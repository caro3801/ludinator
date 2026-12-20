import type { PendingChange } from '../../../application/programme/programmeView'
import type { FestView } from '../../../application/programme/FestView'
import type { QueuedCommand } from './pendingRegistrations'

export type { PendingChange }

const str = (raw: Record<string, unknown>, field: string): string | null => typeof raw[field] === 'string' ? raw[field] as string : null

function asChange(action: string, payload: unknown): PendingChange | null {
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

/**
 * Cancellations and corrections of this device, between the click and the projected state:
 * the queued ones (read again on every connection change and every state, so also found after a reload)
 * plus those sent from this screen until their outcome. An acknowledged one stays until the next state
 * (the ack arrives before the state: no flicker of the old row) — unless the last state already has it
 * (a replay acknowledged as a duplicate after a lost ack: no state follows); a refused one goes at once.
 */
export class PendingChanges {
  private queued: PendingChange[] = []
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

  /** The server refused it: its row is back to normal at once. */
  rejected(change: PendingChange): void {
    this.sent.delete(change)
    this.acked.delete(change)
  }

  setQueue(commands: ReadonlyArray<QueuedCommand>): void {
    this.queued = queuedChanges(commands)
  }

  /** A new projected state: the acknowledged changes are in it. */
  setView(view: FestView): void {
    const names = new Map<string, string | null>()
    for (const activity of view.activities) {
      for (const slot of activity.slots) for (const r of slot.registrations) names.set(r.id, r.personName)
    }
    this.names = names
    this.acked.clear()
  }

  /** The changes to show, oldest first, each kind once per registration (the latest one). */
  rows(): PendingChange[] {
    const rows = new Map<string, PendingChange>()
    for (const c of [...this.queued, ...this.acked, ...this.sent]) {
      const key = `${c.kind}:${c.registrationId}`
      rows.delete(key)
      rows.set(key, c)
    }
    return [...rows.values()]
  }
}
