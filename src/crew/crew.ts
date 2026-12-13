// Page entry point of /: identify the user, then hand the page's connection to the planning screen.
import { startApp } from '../shell/bootstrap'
import { wireCrew } from './wireCrew'
import './adapters/ui/planning/CrewPlanningScreen'

const app = await startApp()
// null: no role, or identification unreachable; the shell's notice already says why.
if (app) {
  const screen = document.querySelector('crew-planning-screen')
  if (screen) wireCrew(screen, app)
}
