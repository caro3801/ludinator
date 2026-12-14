import type { WsClient } from '../client/WsClient'
import { readEditionDays } from '../shared/edition/readEditionDays'
import { toFestView } from './application/programme/FestView'
import type { FestScreen, FestScreenUser } from './adapters/ui/FestScreen'
import './adapters/ui/FestEntryCounter'
import './adapters/ui/FestAttendanceChart'
import { wireLegacyEntries } from './wireLegacyEntries'

/** The part of the page's connection the Fest screen uses. */
export type FestWs = Pick<WsClient, 'send' | 'sendNow' | 'onState' | 'onConnectionChange' | 'onCommandRejected' | 'pendingCommands' | 'connected'>

/**
 * Wires the Fest screen to the page's connection: the projected `fest` state (programme and entry log),
 * the festival days of the `crew` state (either may arrive first), the offline queue (« à envoyer »
 * registrations, read again on every connection change and every state), the refused queued
 * registrations and the legacy counter and chart.
 */
export function wireFest(screen: FestScreen, app: { user: FestScreenUser; ws: FestWs }): void {
  const { ws, user } = app
  screen.user = user
  screen.send = (action, payload) => ws.send('fest', action, payload)

  const counter = document.createElement('fest-entry-counter')
  const chart = document.createElement('fest-attendance-chart')
  screen.entriesPane.replaceChildren(counter)
  screen.attendancePane.replaceChildren(chart)
  const refreshEntries = wireLegacyEntries({ counter: counter as never, chart: chart as never, ws, toast: o => screen.toast(o) })

  let latestEntryLog: unknown = null
  // Chart.js measures its canvas: drawn again once its pane is visible.
  screen.addEventListener('section-change', e => {
    if ((e as CustomEvent<{ section: string }>).detail.section === 'attendance') refreshEntries(latestEntryLog)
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
    latestEntryLog = view.entryLog
    readQueue()
    screen.view = view
    refreshEntries(latestEntryLog)
  })
}
