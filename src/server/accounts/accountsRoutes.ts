import { identityFromClaims } from '../auth/domain/Identity'
import { roleFromClaims } from '../../shared/auth/role'
import { MAX_TOKEN_LENGTH } from '../ConnectionGateway'
import type { TokenVerifier } from '../auth/ports/TokenVerifier'
import { DirectoryUnavailableError, UnknownAccountError, type UserDirectory } from './ports/UserDirectory'

const BASE = '/admin/accounts'

export interface AccountsRoutesDeps {
  verifier: TokenVerifier
  /** Null when the technical Keycloak client is not configured. */
  directory: UserDirectory | null
  /** Current time in milliseconds. */
  now?: () => number
}

type Route = { kind: 'list' } | { kind: 'grant'; id: string } | { kind: 'unknown' }

function respond(status: number, error?: string, body?: unknown): Response {
  const headers: Record<string, string> = { 'Cache-Control': 'no-store' }
  if (status === 401) headers['WWW-Authenticate'] = 'Bearer'
  if (body !== undefined) return Response.json(body, { status, headers })
  if (error !== undefined) return Response.json({ error }, { status, headers })
  return new Response(null, { status, headers })
}

function parseRoute(pathname: string): Route {
  if (pathname === BASE) return { kind: 'list' }
  const parts = pathname.slice(BASE.length + 1).split('/')
  if (parts.length === 2 && parts[0] !== '' && parts[1] === 'staff') {
    try {
      const id = decodeURIComponent(parts[0])
      // Dot segments would be normalized away by fetch and escape `/users/{id}`.
      return id === '.' || id === '..' ? { kind: 'unknown' } : { kind: 'grant', id }
    } catch {
      return { kind: 'unknown' }
    }
  }
  return { kind: 'unknown' }
}

/**
 * Admin-only HTTP routes over the Keycloak account directory. Returns null for any URL that is
 * not under `/admin/accounts`. Checks run in order: token (401), admin role (403), directory
 * configured (503), then the route itself (404/405) and the directory's own errors (502/404).
 */
export function createAccountsRoutes(deps: AccountsRoutesDeps): (req: Request) => Promise<Response | null> {
  const now = deps.now ?? Date.now

  async function authenticate(req: Request): Promise<'unauthenticated' | 'forbidden' | null> {
    const header = req.headers.get('Authorization') ?? ''
    const match = /^bearer +(\S+)$/i.exec(header)
    const token = match?.[1]
    if (token === undefined || token.length > MAX_TOKEN_LENGTH) return 'unauthenticated'
    let claims: unknown
    try {
      claims = await deps.verifier.verify(token)
    } catch {
      return 'unauthenticated'
    }
    // Same as the gateway: the verifier tolerates clock skew, an identity past `exp` is refused.
    const role = roleFromClaims(claims)
    if (role === null) {
      const c = claims as { sub?: unknown; exp?: unknown } | null
      const valid = typeof c?.sub === 'string' && c.sub !== '' && typeof c.exp === 'number' && c.exp * 1000 > now()
      return valid ? 'forbidden' : 'unauthenticated'
    }
    const identity = identityFromClaims(claims)
    if (identity === null || now() >= identity.expiresAt) return 'unauthenticated'
    return identity.role === 'admin' ? null : 'forbidden'
  }

  return async (req) => {
    const { pathname } = new URL(req.url)
    if (pathname !== BASE && !pathname.startsWith(`${BASE}/`)) return null

    const denied = await authenticate(req)
    if (denied !== null) return respond(denied === 'forbidden' ? 403 : 401, denied)
    const directory = deps.directory
    if (directory === null) return respond(503, 'unavailable')

    const route = parseRoute(pathname)
    if (route.kind === 'unknown') return respond(404, 'not-found')
    const allowed = route.kind === 'list' ? 'GET' : 'POST'
    if (req.method !== allowed) return respond(405, 'method')

    try {
      if (route.kind === 'list') return respond(200, undefined, { accounts: await directory.listAccounts() })
      await directory.grantStaff(route.id)
      return respond(204)
    } catch (err) {
      if (err instanceof UnknownAccountError) return respond(404, 'not-found')
      if (err instanceof DirectoryUnavailableError) return respond(502, 'directory')
      console.error(`[accounts] unexpected error: ${err instanceof Error ? err.name : 'unknown'}`)
      return respond(500, 'internal')
    }
  }
}
