import { WsClient } from '../client/WsClient'
import { startKeycloakSession } from '../auth/adapters/KeycloakAuthSession'
import type { AuthStart } from '../auth/ports/AuthSession'
import type { CurrentUser } from '../auth/domain/CurrentUser'
import { isAllowed } from './domain/roleVisibility'
import { LOGOUT_REQUESTED, type AppShell } from './adapters/ui/AppShell'

export interface StartAppDeps {
  start?: () => Promise<AuthStart>
  createWs?: (getToken: () => Promise<string>) => WsClient
  /** The page's shell; `undefined` → the `<app-shell>` of the document, `null` → none. */
  shell?: AppShell | null
  /** Where `[data-requires-role]` elements are looked for; defaults to the document. */
  root?: ParentNode
}

/** Same URL as the pages use: the page host, `/ws`, secure when the page is. */
function pageWsClient(getToken: () => Promise<string>): WsClient {
  const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return new WsClient(`${wsProtocol}//${window.location.host}/ws`, { getToken })
}

function hideForbidden(root: ParentNode, role: CurrentUser['role']): void {
  for (const element of root.querySelectorAll<HTMLElement>('[data-requires-role]')) {
    if (!isAllowed(element.getAttribute('data-requires-role'), role)) element.hidden = true
  }
}

/**
 * Common start of every page: identifies the user, then creates **the** page's WsClient.
 * Returns null when the app cannot start (no role, identification service unreachable);
 * the shell then shows the blocking notice.
 */
export async function startApp(deps: StartAppDeps = {}): Promise<{ user: CurrentUser; ws: WsClient } | null> {
  const start = deps.start ?? startKeycloakSession
  const createWs = deps.createWs ?? pageWsClient
  const shell = deps.shell === undefined ? document.querySelector('app-shell') : deps.shell
  const root = deps.root ?? document

  const started = await start()
  if (started.kind === 'unreachable') {
    if (shell) shell.problem = 'unreachable'
    return null
  }
  if (started.kind === 'no-role') {
    if (shell) {
      shell.addEventListener(LOGOUT_REQUESTED, () => void started.logout())
      shell.problem = 'no-role'
    }
    return null
  }

  const { session } = started
  const { user } = session
  const ws = createWs(() => session.getToken())
  hideForbidden(root, user.role)
  if (shell) {
    shell.user = user
    shell.connection = ws
    shell.addEventListener(LOGOUT_REQUESTED, () => void session.logout())
    ws.onCommandRejected(() => shell.notifyRejected())
    // The role was removed mid-session; other auth errors keep retrying and show in the sync badge.
    ws.onAuthFailed(error => { if (error === 'no-role') shell.problem = 'no-role' })
  }
  return { user, ws }
}
