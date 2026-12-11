// Page entry point of /admin.html: identify the user, then hand the page's connection and user to the panel.
import { startApp } from '../shell/bootstrap'
import { HttpAccountsApi } from './adapters/HttpAccountsApi'
import './ui/AdminPanel'
import './ui/AdminAccounts'
import type { CrewAccountsState } from './ui/AdminAccounts'

const app = await startApp()
// null: no role or identification unreachable; the shell's notice already says why.
if (app) {
  const panel = document.querySelector('admin-panel')
  if (panel) {
    panel.ws = app.ws
    panel.user = app.user
    if (app.user.role === 'admin') {
      const accounts = document.createElement('admin-accounts')
      accounts.api = new HttpAccountsApi(app.getToken)
      accounts.ws = app.ws
      app.ws.onState('crew', data => {
        accounts.crew = data as CrewAccountsState
      })
      panel.accounts = accounts
      // The panel was rendered when the user was set: render again to place the view.
      panel.user = app.user
    }
  }
}
