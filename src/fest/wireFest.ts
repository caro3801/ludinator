import type { WsClient } from '../client/WsClient'
import { readEditionDays } from '../shared/edition/readEditionDays'
import { toFestView, type EntryView } from './application/programme/FestView'
import type { FestScreen, FestScreenUser } from './adapters/ui/FestScreen'
import './adapters/ui/FestAttendanceChart'
import type { FestAttendanceChart } from './adapters/ui/FestAttendanceChart'
import { wireLegacyAttendance } from './wireLegacyAttendance'

/** The part of the page's connection the Fest screen uses. */
export type FestWs = Pick<WsClient, 'send' | 'sendNow' | 'onState' | 'onConnectionChange' | 'onCommandRejected' | 'pendingCommands' | 'connected'>

/**
 * Wires the Fest screen to the page's connection: the projected `fest` state (programme and entries),
 * the festival days of the `crew` state (either may arrive first), the offline queue (« à envoyer »
 * registrations, read again on every connection change and every state), the refused queued
 * registrations and the legacy attendance chart. The « Entrées » pane stays empty until the new counter.
 */
export function wireFest(screen: FestScreen, app: { user: FestScreenUser; ws: FestWs }): void {
  const { ws, user } = app
  screen.user = user
  screen.send = (action, payload) => ws.send('fest', action, payload)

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
  ws.onCommandRejected(rejection => {
    if (rejection.module !== 'fest' || rejection.action !== 'RegisterToActivity') return
    readQueue()
    screen.registrationRefused(rejection)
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
