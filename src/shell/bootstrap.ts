import { WsClient } from '../client/WsClient'
import { startKeycloakSession } from '../auth/adapters/KeycloakAuthSession'
import type { AuthStart } from '../auth/ports/AuthSession'
import type { CurrentUser } from '../auth/domain/CurrentUser'
import { isAllowed } from './domain/roleVisibility'
import { LOGOUT_REQUESTED, type AppShell } from './adapters/ui/AppShell'

/** What a page gets once the user is identified: who they are and **the** page's connection. */
export interface StartedApp {
  user: CurrentUser
  ws: WsClient
}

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

const REQUIRES_ROLE = 'data-requires-role'

function hideForbiddenIn(root: ParentNode, role: CurrentUser['role']): void {
  if (root instanceof Element) hideIfForbidden(root, role)
  for (const element of root.querySelectorAll<HTMLElement>(`[${REQUIRES_ROLE}]`)) hideIfForbidden(element, role)
}

function hideIfForbidden(element: Element, role: CurrentUser['role']): void {
  if (!(element instanceof HTMLElement) || !element.hasAttribute(REQUIRES_ROLE)) return
  if (!isAllowed(element.getAttribute(REQUIRES_ROLE), role)) element.hidden = true
}

/** One app per page: a new start replaces the previous watcher. */
let roleWatcher: MutationObserver | null = null

function stopWatchingRoles(): void {
  roleWatcher?.disconnect()
  roleWatcher = null
}

/** Hides forbidden elements now and as pages render them later (added nodes or a new attribute). */
function hideForbidden(root: ParentNode, role: CurrentUser['role']): void {
  stopWatchingRoles() // a start that overlapped this one may have installed its own
  hideForbiddenIn(root, role)
  roleWatcher = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') hideIfForbidden(record.target as Element, role)
      for (const node of record.addedNodes) if (node instanceof Element) hideForbiddenIn(node, role)
    }
  })
  roleWatcher.observe(root as Node, { subtree: true, childList: true, attributes: true, attributeFilter: [REQUIRES_ROLE] })
}

/** A failed sign-out must not become an unhandled rejection; the name is enough to diagnose. */
function logout(run: () => Promise<void>): void {
  run().catch((error: unknown) => {
    console.error('[auth] logout failed', error instanceof Error ? error.name : typeof error)
  })
}

/**
 * Common start of every page: identifies the user, then creates **the** page's WsClient.
 * Returns null when the app cannot start (no role, identification service unreachable);
 * the shell then shows the blocking notice.
 */
export async function startApp(deps: StartAppDeps = {}): Promise<StartedApp | null> {
  const start = deps.start ?? startKeycloakSession
  const createWs = deps.createWs ?? pageWsClient
  const shell = deps.shell === undefined ? document.querySelector('app-shell') : deps.shell
  const root = deps.root ?? document

  stopWatchingRoles()
  const started = await start()
  if (started.kind === 'unreachable') {
    if (shell) shell.problem = 'unreachable'
    return null
  }
  if (started.kind === 'no-role') {
    if (shell) {
      shell.addEventListener(LOGOUT_REQUESTED, () => logout(() => started.logout()))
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
    shell.addEventListener(LOGOUT_REQUESTED, () => logout(() => session.logout()))
    // Only a refusal on rights: domain errors (overlap, validation) and 'internal' are not about rights.
    ws.onCommandRejected(rejection => { if (rejection.error === 'forbidden') shell.notifyRejected() })
    // The role was removed mid-session; other auth errors keep retrying and show in the sync badge.
    ws.onAuthFailed(error => { if (error === 'no-role') shell.problem = 'no-role' })
  }
  return { user, ws }
}
