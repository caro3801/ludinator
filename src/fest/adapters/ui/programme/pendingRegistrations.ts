import type { FestView } from '../../../application/programme/FestView'
import { ordinal } from '../../../application/programme/programmeView'

/** A command of the offline queue, as the connection lists it (structural: no client import here). */
export interface QueuedCommand {
  module: string
  action: string
  payload: unknown
}

/** A registration sent from this device and not yet in the projected state. */
export interface PendingRegistration {
  registrationId: string
  activityId: string
  slotId: string
  personName: string
}

/** A registration of this device that the server put on the waitlist. */
export interface WaitlistNotice {
  personName: string
  rank: number
  activityName: string
  startTime: string
}

const FIELDS = ['registrationId', 'activityId', 'slotId', 'personName'] as const

function asRegistration(payload: unknown): PendingRegistration | null {
  if (typeof payload !== 'object' || payload === null) return null
  const raw = payload as Record<string, unknown>
  if (!FIELDS.every(f => typeof raw[f] === 'string')) return null
  const [registrationId, activityId, slotId, personName] = FIELDS.map(f => raw[f] as string)
  return { registrationId, activityId, slotId, personName }
}

/** The `fest/RegisterToActivity` commands of the offline queue, oldest first. */
export function queuedRegistrations(commands: ReadonlyArray<QueuedCommand>): PendingRegistration[] {
  return commands
    .filter(c => c.module === 'fest' && c.action === 'RegisterToActivity')
    .map(c => asRegistration(c.payload))
    .filter((r): r is PendingRegistration => r !== null)
}

/** « Léa est en liste d'attente (1re) pour Tournoi 15:00 ». */
export function waitlistMessage(notice: WaitlistNotice): string {
  return `${notice.personName} est en liste d'attente (${ordinal(notice.rank)}) pour ${notice.activityName} ${notice.startTime}`
}

/**
 * Registrations sent from this device, between the click and the projected state:
 * - « à envoyer » rows = the queued registrations plus the acknowledged ones, minus those the state
 *   already contains (the ack arrives before the state: acknowledged ids are kept until then);
 * - tracked registrations (sent here, or found in the queue after a reload) are watched until they reach
 *   the state; one that arrives on the waitlist gives a single notice, then is forgotten.
 * Names live here in memory only while tracked.
 */
export class PendingRegistrations {
  private queued: PendingRegistration[] = []
  private readonly acked = new Map<string, PendingRegistration>()
  private readonly tracked = new Map<string, PendingRegistration>()
  private present: ReadonlySet<string> = new Set()

  /** A registration just sent from this screen. */
  track(registration: PendingRegistration): void {
    this.tracked.set(registration.registrationId, registration)
  }

  /** The server accepted it; its state may not have arrived yet. */
  acknowledged(registration: PendingRegistration): void {
    if (!this.present.has(registration.registrationId)) this.acked.set(registration.registrationId, registration)
  }

  /** The server refused it: its row goes away and nothing more is said about it. */
  rejected(registrationId: string): void {
    this.acked.delete(registrationId)
    this.tracked.delete(registrationId)
  }

  /** The offline queue, read again on every connection change and every state. */
  setQueue(commands: ReadonlyArray<QueuedCommand>): void {
    this.queued = queuedRegistrations(commands).filter(r => !this.present.has(r.registrationId))
    for (const r of this.queued) if (!this.tracked.has(r.registrationId)) this.tracked.set(r.registrationId, r)
  }

  /** A new projected state: returns the waitlist notices to show (each one once). */
  setView(view: FestView): WaitlistNotice[] {
    const present = new Set<string>()
    const notices: WaitlistNotice[] = []
    for (const activity of view.activities) {
      for (const slot of activity.slots) {
        for (const registration of slot.registrations) {
          present.add(registration.id)
          const mine = this.tracked.get(registration.id)
          if (!mine) continue
          this.tracked.delete(registration.id)
          if (registration.waitlisted) {
            notices.push({ personName: mine.personName, rank: registration.rank ?? 1, activityName: activity.name, startTime: slot.startTime })
          }
        }
      }
    }
    this.present = present
    for (const id of [...this.acked.keys()]) if (present.has(id)) this.acked.delete(id)
    this.queued = this.queued.filter(r => !present.has(r.registrationId))
    return notices
  }

  /** The « à envoyer » rows, oldest first, each registration once. */
  rows(): PendingRegistration[] {
    const rows = new Map<string, PendingRegistration>()
    for (const r of [...this.queued, ...this.acked.values()]) if (!rows.has(r.registrationId)) rows.set(r.registrationId, r)
    return [...rows.values()]
  }
}
