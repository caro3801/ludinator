import type { WsClient } from '../client/WsClient'
import { readEditionDays } from '../shared/edition/readEditionDays'
import { toFestView, type EntryView } from './application/programme/FestView'
import type { FestScreen, FestScreenUser } from './adapters/ui/FestScreen'
import './adapters/ui/FestAttendanceChart'
import type { FestAttendanceChart } from './adapters/ui/FestAttendanceChart'
import { wireLegacyAttendance } from './wireLegacyAttendance'
import { festRefusalMessage } from './application/programme/festRefusals'

/** The part of the page's connection the Fest screen uses. */
export type FestWs = Pick<WsClient, 'send' | 'sendNow' | 'onState' | 'onConnectionChange' | 'onCommandRejected' | 'pendingCommands' | 'connected'>

/**
 * Wires the Fest screen to the page's connection: the projected `fest` state (programme and entries),
 * the festival days of the `crew` state (either may arrive first), the offline queue (« à envoyer »
 * registrations and entries, read again on every connection change and every state), the refused queued
 * registrations and entries, and the legacy attendance chart.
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

  const chart = document.createElement('fest-attendance-chart') as FestAttendanceChart
  screen.attendancePane.replaceChildren(chart)
  const refreshAttendance = wireLegacyAttendance({ chart })

  let latestEntries: readonly EntryView[] = []
  // Chart.js measures its canvas: drawn again once its pane is visible.
  screen.addEventListener('section-change', e => {
    if ((e as CustomEvent<{ section: string }>).detail.section === 'attendance') refreshAttendance(latestEntries)
  })

  const readQueue = () => {
    screen.online = ws.connected
    screen.queue = ws.pendingCommands()
  }
  readQueue()
  ws.onConnectionChange(readQueue)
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
    latestEntries = view.entries
    readQueue()
    screen.view = view
    refreshAttendance(latestEntries)
  })
}
