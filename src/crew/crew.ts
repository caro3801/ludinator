// Page entry point of /: identify the user, then hand the page's connection to the planning screen.
import { startApp } from '../shell/bootstrap'
import { toCrewView } from './application/planning/CrewView'
import './adapters/ui/planning/CrewPlanningScreen'

const app = await startApp()
// null: no role, or identification unreachable; the shell's notice already says why.
if (app) {
  const screen = document.querySelector('crew-planning-screen')
  if (screen) {
    const { ws } = app
    const IS_READONLY = app.user.role !== 'admin'
    screen.readonly = IS_READONLY
    screen.send = (action, payload) => ws.send('crew', action, payload)
    ws.onState('crew', data => {
      screen.view = toCrewView(data)
    })
  }
}
