// Page entry point of /fest.html: identify the user, then hand the page's connection to the Fest screen.
import { startApp } from '../shell/bootstrap'
import { wireFest } from './wireFest'
import type { FestScreen } from './adapters/ui/FestScreen'
import './adapters/ui/FestScreen'

const app = await startApp()
// null: no role, or identification unreachable; the shell's notice already says why.
if (app) {
  const screen = document.querySelector<FestScreen>('fest-screen')
  if (screen) wireFest(screen, app)
}
