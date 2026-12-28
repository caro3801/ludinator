import { toCrewView } from './application/planning/CrewView'
import type { CrewPlanningScreen, CrewScreenUser } from './adapters/ui/planning/CrewPlanningScreen'
import type { WsClient } from '../client/WsClient'
import { LocalStoragePlanningSortStore } from './adapters/storage/LocalStoragePlanningSortStore'

/** The part of the page's connection the Crew screen uses. */
export type CrewWs = Pick<WsClient, 'send' | 'sendNow' | 'onConnectionChange' | 'onState' | 'connected'>

/**
 * Wires the Crew screen to the page's connection. The Planning (admin) and the presence go through `send`
 * (offline queue); « Mes créneaux » slot actions go through `sendNow` (online only, never queued).
 */
export function wireCrew(screen: CrewPlanningScreen, app: { user: CrewScreenUser; ws: CrewWs }): void {
  const { ws, user } = app
  screen.readonly = user.role !== 'admin'
  screen.user = user
  screen.sortStore = new LocalStoragePlanningSortStore()
  screen.send = (action, payload) => ws.send('crew', action, payload)
  const mine = screen.mySlots
  mine.send = (action, payload) => ws.sendNow('crew', action, payload)
  mine.sendPresence = payload => ws.send('crew', 'SetVolunteerPresence', payload)
  mine.online = ws.connected
  ws.onConnectionChange(({ connected }) => {
    mine.online = connected
    // Never from ws.connected: it is false while the page connects, which is loading, not offline.
    screen.online = connected
  })
  ws.onState('crew', data => {
    screen.view = toCrewView(data)
  })
}
