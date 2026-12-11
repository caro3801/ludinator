// Page entry point of /admin.html: identify the user, then hand the page's connection and user to the panel.
import { startApp } from '../shell/bootstrap'
import './ui/AdminPanel'

const app = await startApp()
// null: no role or identification unreachable; the shell's notice already says why.
if (app) {
  const panel = document.querySelector('admin-panel')
  if (panel) {
    panel.ws = app.ws
    panel.user = app.user
  }
}
