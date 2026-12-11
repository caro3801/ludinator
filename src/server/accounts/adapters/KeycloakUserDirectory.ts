import type { Role } from '../../../shared/auth/role'
import {
  DirectoryUnavailableError,
  UnknownAccountError,
  type DirectoryAccount,
  type UserDirectory,
} from '../ports/UserDirectory'

export { DirectoryUnavailableError, UnknownAccountError }

const PAGE_SIZE = 100
const TOKEN_MARGIN_MS = 30_000
const SERVICE_ACCOUNT_PREFIX = 'service-account-'

interface KeycloakUser {
  id: string
  username: string
  firstName?: string
  lastName?: string
}

export interface KeycloakUserDirectoryOptions {
  url: string
  realm: string
  clientId: string
  clientSecret: string
  fetch?: typeof fetch
  /** Current time in milliseconds. */
  now?: () => number
}

/**
 * The Keycloak Admin REST API behind the `UserDirectory` port, authenticated with a
 * client_credentials token. Error messages carry the HTTP status and the URL path only:
 * never the secret, the token or a response body.
 */
export class KeycloakUserDirectory implements UserDirectory {
  private readonly url: string
  private readonly realm: string
  private readonly clientId: string
  private readonly clientSecret: string
  private readonly fetch: typeof fetch
  private readonly now: () => number
  private token: { value: string; expiresAt: number } | null = null

  constructor(opts: KeycloakUserDirectoryOptions) {
    this.url = opts.url.replace(/\/+$/, '')
    this.realm = encodeURIComponent(opts.realm)
    this.clientId = opts.clientId
    this.clientSecret = opts.clientSecret
    this.fetch = opts.fetch ?? globalThis.fetch
    this.now = opts.now ?? Date.now
  }

  async listAccounts(): Promise<DirectoryAccount[]> {
    const users = await this.paginate<KeycloakUser>('/users', { briefRepresentation: 'true' })
    const admins = new Set((await this.paginate<KeycloakUser>('/roles/admin/users')).map((u) => u.id))
    const staff = new Set((await this.paginate<KeycloakUser>('/roles/staff/users')).map((u) => u.id))
    return users.filter((u) => !u.username.startsWith(SERVICE_ACCOUNT_PREFIX)).map((u) => ({
      id: u.id,
      name: displayName(u),
      username: u.username,
      role: roleOf(u.id, admins, staff),
    }))
  }

  async grantStaff(accountId: string): Promise<void> {
    // Dot segments would be normalized away by fetch and escape `/users/{id}`.
    if (accountId === '' || accountId === '.' || accountId === '..') throw new UnknownAccountError()
    const role = await this.json(await this.admin('GET', '/roles/staff'), this.adminPath('/roles/staff'))
    const path = `/users/${encodeURIComponent(accountId)}/role-mappings/realm`
    const res = await this.admin('POST', path, JSON.stringify([role]), { notFound: () => new UnknownAccountError() })
    await res.body?.cancel()
  }

  private async paginate<T>(path: string, params: Record<string, string> = {}): Promise<T[]> {
    const all: T[] = []
    for (let first = 0; ; first += PAGE_SIZE) {
      const query = new URLSearchParams({ ...params, first: String(first), max: String(PAGE_SIZE) })
      const page = await this.json(await this.admin('GET', `${path}?${query}`), this.adminPath(path))
      if (!Array.isArray(page)) {
        throw new DirectoryUnavailableError(`Keycloak: unexpected response on ${this.adminPath(path)}`)
      }
      all.push(...(page as T[]))
      if (page.length < PAGE_SIZE) return all
    }
  }

  private async admin(
    method: 'GET' | 'POST',
    pathAndQuery: string,
    body?: string,
    opts: { notFound?: () => Error } = {},
  ): Promise<Response> {
    const token = await this.accessToken()
    const path = this.adminPath(pathAndQuery)
    const headers: Record<string, string> = { authorization: `Bearer ${token}`, accept: 'application/json' }
    if (body !== undefined) headers['content-type'] = 'application/json'
    const res = await this.send(path, { method, headers, body })
    if (res.status === 404 && opts.notFound) {
      await res.body?.cancel()
      throw opts.notFound()
    }
    return this.ok(res, path)
  }

  private adminPath(path: string): string {
    return `/admin/realms/${this.realm}${path}`
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.now() < this.token.expiresAt) return this.token.value
    const path = `/realms/${this.realm}/protocol/openid-connect/token`
    const res = await this.ok(
      await this.send(path, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: this.clientId,
          client_secret: this.clientSecret,
        }).toString(),
      }),
      path,
    )
    const data = (await this.json(res, path)) as { access_token?: unknown; expires_in?: unknown } | null
    if (typeof data?.access_token !== 'string' || typeof data.expires_in !== 'number') {
      throw new DirectoryUnavailableError(`Keycloak: unexpected token response on ${path}`)
    }
    // With expires_in ≤ 30 s the expiry is already past: nothing is cached and every
    // API request asks for a fresh token.
    this.token = { value: data.access_token, expiresAt: this.now() + data.expires_in * 1000 - TOKEN_MARGIN_MS }
    return this.token.value
  }

  /** Parses a JSON body; a body that is not JSON (an HTML proxy page…) means the directory is unavailable. */
  private async json(res: Response, path: string): Promise<unknown> {
    try {
      return await res.json()
    } catch {
      throw new DirectoryUnavailableError(`Keycloak: unexpected response on ${stripQuery(path)}`)
    }
  }

  private async send(path: string, init: RequestInit): Promise<Response> {
    try {
      return await this.fetch(`${this.url}${path}`, init)
    } catch {
      throw new DirectoryUnavailableError(`Keycloak unreachable on ${stripQuery(path)}`)
    }
  }

  private async ok(res: Response, path: string): Promise<Response> {
    if (res.ok) return res
    await res.body?.cancel()
    throw new DirectoryUnavailableError(`Keycloak ${res.status} on ${stripQuery(path)}`)
  }
}

function displayName(u: KeycloakUser): string {
  const full = [u.firstName, u.lastName].map((s) => s?.trim()).filter(Boolean).join(' ')
  return full || u.username
}

function roleOf(id: string, admins: Set<string>, staff: Set<string>): Role | null {
  if (admins.has(id)) return 'admin'
  if (staff.has(id)) return 'staff'
  return null
}

function stripQuery(path: string): string {
  return path.split('?')[0]
}
