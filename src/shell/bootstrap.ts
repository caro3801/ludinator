import { StoredQueue, userQueueKey, WsClient } from '../client/WsClient'
import { startKeycloakSession } from '../auth/adapters/KeycloakAuthSession'
import type { AuthStart } from '../auth/ports/AuthSession'
import type { CurrentUser } from '../auth/domain/CurrentUser'
import { isAllowed } from './domain/roleVisibility'
import { LOGOUT_REQUESTED, PASSKEY_REQUESTED, type AppShell } from './adapters/ui/AppShell'

/** What a page gets once the user is identified: who they are and **the** page's connection. */
export interface StartedApp {
  user: CurrentUser
  ws: WsClient
  /** The session's access token (refreshed on demand), for the page's HTTP calls. */
  getToken: () => Promise<string>
}

export interface StartAppDeps {
  start?: () => Promise<AuthStart>
  /** `queueKey`: the user's own offline queue (`ludinator:queue:<sub>`). */
  createWs?: (getToken: () => Promise<string>, queueKey: string) => WsClient
  /** The page's shell; `undefined` → the `<app-shell>` of the document, `null` → none. */
  shell?: AppShell | null
  /** Where `[data-requires-role]` elements are looked for; defaults to the document. */
  root?: ParentNode
}

/** Same URL as the pages use: the page host, `/ws`, secure when the page is. */
function pageWsClient(getToken: () => Promise<string>, queueKey: string): WsClient {
  const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return new WsClient(`${wsProtocol}//${window.location.host}/ws`, { getToken, queueKey })
}

/** One offline queue per account: a command typed by one user is never replayed under another. */
function queueKeyFor(user: CurrentUser): string {
  return userQueueKey(user.id)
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

/**
 * The app cannot start: only the shell (and its blocking notice) stays visible.
 * The page content is every child of `root` (of `<body>` for the document) that is not the
 * shell and does not contain it: the pages' Bootstrap containers, fixed cards, `<main>`…
 * Hidden with the `hidden` attribute, which the design system makes authoritative.
 */
function hidePageContent(root: ParentNode, shell: Element | null): void {
  const container = root instanceof Document ? root.body : root
  if (!container) return
  for (const child of Array.from(container.children)) {
    if (!(child instanceof HTMLElement) || child.tagName === 'SCRIPT') continue
    if (shell && (child === shell || child.contains(shell))) continue
    child.hidden = true
  }
}

/** A failed sign-out must not become an unhandled rejection; the name is enough to diagnose. */
function logout(run: () => Promise<void>): void {
  run().catch((error: unknown) => {
    console.error('[auth] logout failed', error instanceof Error ? error.name : typeof error)
  })
}

/** Navigates to Keycloak; a failure must not become an unhandled rejection either. */
function addPasskey(run: () => Promise<void>): void {
  run().catch((error: unknown) => {
    console.error('[auth] add passkey failed', error instanceof Error ? error.name : typeof error)
  })
}

/**
 * Common start of every page: identifies the user, then creates **the** page's WsClient.
 * Returns null when the app cannot start (no role, identification service unreachable);
 * the shell then shows the blocking notice and the page content under `root` is hidden
 * (see hidePageContent): no admin-only zone, no empty skeleton under the notice.
 */
export async function startApp(deps: StartAppDeps = {}): Promise<StartedApp | null> {
  const start = deps.start ?? startKeycloakSession
  const createWs = deps.createWs ?? pageWsClient
  const shell = deps.shell === undefined ? document.querySelector('app-shell') : deps.shell
  const root = deps.root ?? document

  stopWatchingRoles()
  const started = await start()
  if (started.kind === 'unreachable') {
    hidePageContent(root, shell)
    if (shell) shell.problem = 'unreachable'
    return null
  }
  if (started.kind === 'no-role') {
    hidePageContent(root, shell)
    if (shell) {
      // No WsClient here: sign-out checks this account's stored queue with the same rule (empty → removed, else confirmed).
      shell.offlineQueue = started.id === '' ? null : new StoredQueue(userQueueKey(started.id))
      shell.addEventListener(LOGOUT_REQUESTED, () => logout(() => started.logout()))
      shell.pendingAccount = { name: started.name }
      shell.problem = 'no-role'
    }
    return null
  }

  const { session } = started
  const { user } = session
  const getToken = (): Promise<string> => session.getToken()
  const ws = createWs(getToken, queueKeyFor(user))
  hideForbidden(root, user.role)
  if (shell) {
    shell.user = user
    shell.connection = ws
    // Checked at sign-out: an empty queue is removed, a non-empty one is confirmed then removed.
    shell.offlineQueue = ws
    shell.addEventListener(LOGOUT_REQUESTED, () => logout(() => session.logout()))
    shell.addEventListener(PASSKEY_REQUESTED, () => addPasskey(() => session.addPasskey()))
    // Only a refusal on rights: domain errors (overlap, validation) and 'internal' are not about rights.
    ws.onCommandRejected(rejection => { if (rejection.error === 'forbidden') shell.notifyRejected() })
  }
  // The role was removed mid-session: same blocked page as a no-role start.
  // Other auth errors keep retrying and show in the sync badge.
  ws.onAuthFailed(error => {
    if (error !== 'no-role') return
    hidePageContent(root, shell)
    if (shell) shell.problem = 'no-role'
  })
  return { user, ws, getToken }
}
