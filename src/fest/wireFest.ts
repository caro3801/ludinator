import type { WsClient } from '../client/WsClient'
import { readEditionDays } from '../shared/edition/readEditionDays'
import { toFestView } from './application/programme/FestView'
import type { FestScreen, FestScreenUser } from './adapters/ui/FestScreen'
import { festRefusalMessage } from './application/programme/festRefusals'

/** The part of the page's connection the Fest screen uses. */
export type FestWs = Pick<WsClient, 'send' | 'sendNow' | 'onState' | 'onConnectionChange' | 'onCommandRejected' | 'pendingCommands' | 'connected'>

/**
 * Wires the Fest screen to the page's connection: the projected `fest` state (programme and entries),
 * the festival days of the `crew` state (either may arrive first; the screen passes both on to its
 * « Fréquentation » view), the offline queue (« à envoyer » registrations and entries, read again on every
 * connection change and every state), and the refused queued registrations, cancellations, corrections and entries.
 *
 * A refused queued `RecordEntry` is told here, and only here (the counter ignores its own promise):
 * identical messages are told once while their toast is shown, so a phone flushing a burst of stale
 * entries after a reset gets one toast, not ten (each would replace the previous one). Such a late
 * message opts in to `waitForAction`: it waits while the counter's « Annuler » toast is open, so the undo
 * is kept and a pending deletion is not sent by a late refusal.
 */
export function wireFest(screen: FestScreen, app: { user: FestScreenUser; ws: FestWs }): void {
  const { ws, user } = app
  screen.user = user
  screen.send = (action, payload) => ws.send('fest', action, payload)
  screen.entryCounter.pendingCommands = () => ws.pendingCommands()

  const readQueue = () => {
    screen.online = ws.connected
    screen.queue = ws.pendingCommands()
  }
  readQueue()
  let wasConnected = ws.connected
  let knownLength = ws.pendingCommands().length
  ws.onConnectionChange(({ connected, queueLength }) => {
    // Never from ws.connected: it is false while the page connects, which is loading, not offline. A command
    // queued meanwhile (an entry) is notified here too: the queue changed, the connection was not lost.
    if (connected || wasConnected || queueLength === knownLength) screen.connectionLost = !connected
    wasConnected = connected
    knownLength = queueLength
    readQueue()
  })
  const shownRefusals = new Set<string>()
  const tellEntryRefusal = (error: string) => {
    const message = festRefusalMessage(new Error(error))
    if (message === null || shownRefusals.has(message)) return
    shownRefusals.add(message)
    screen.toast({ message, waitForAction: true, onClose: () => shownRefusals.delete(message) })
  }
  ws.onCommandRejected(rejection => {
    if (rejection.module !== 'fest') return
    if (rejection.action === 'RegisterToActivity') {
      readQueue()
      screen.registrationRefused(rejection)
    } else if (rejection.action === 'CancelRegistration' || rejection.action === 'UpdateRegistration') {
      readQueue()
      screen.changeRefused(rejection) // told here only without a live promise (sent before a reload)
    } else if (rejection.action === 'RecordEntry') {
      readQueue()
      tellEntryRefusal(rejection.error)
    }
  })

  ws.onState('crew', data => {
    screen.editionDays = readEditionDays(data)
  })
  ws.onState('fest', data => {
    const view = toFestView(data)
    readQueue()
    screen.view = view
  })
}
