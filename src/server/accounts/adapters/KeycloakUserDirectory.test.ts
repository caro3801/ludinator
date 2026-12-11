import { describe, it, expect } from 'vitest'
import { KeycloakUserDirectory } from './KeycloakUserDirectory'
import { DirectoryUnavailableError, UnknownAccountError } from '../ports/UserDirectory'

const URL_ = 'http://kc.test'
const REALM = 'ludinator'
const ADMIN = `${URL_}/admin/realms/${REALM}`
const TOKEN_URL = `${URL_}/realms/${REALM}/protocol/openid-connect/token`
const STAFF_ROLE = { id: 'role-staff-id', name: 'staff', composite: false }

interface Recorded { method: string; url: string; headers: Headers; body: string | null }
interface KcUser { id: string; username: string; firstName?: string; lastName?: string }

/** A fake Keycloak: records every request and answers from in-memory users and role members. */
function fakeKeycloak(opts: {
  users?: KcUser[]
  roles?: { admin?: string[]; staff?: string[] }
  status?: (method: string, path: string) => number | undefined
  /** Replaces the whole response for a request when it returns one. */
  respond?: (method: string, path: string) => Response | undefined
  expiresIn?: number
} = {}) {
  const users = opts.users ?? []
  const roles = { admin: opts.roles?.admin ?? [], staff: opts.roles?.staff ?? [] }
  const requests: Recorded[] = []
  let tokens = 0
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
  const page = <T>(items: T[], u: URL) => {
    const first = Number(u.searchParams.get('first') ?? 0)
    const max = Number(u.searchParams.get('max') ?? 100)
    return items.slice(first, first + max)
  }
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    const body = typeof init?.body === 'string' ? init.body : init?.body ? String(init.body) : null
    requests.push({ method, url, headers: new Headers(init?.headers), body })
    const u = new URL(url)
    const forced = opts.status?.(method, u.pathname)
    if (forced !== undefined) return new Response('boom', { status: forced })
    const replaced = opts.respond?.(method, u.pathname)
    if (replaced) return replaced
    if (url === TOKEN_URL && method === 'POST') {
      tokens++
      return json({ access_token: `tok-${tokens}`, expires_in: opts.expiresIn ?? 300, token_type: 'Bearer' })
    }
    const path = u.pathname.replace(`/admin/realms/${REALM}`, '')
    if (path === '/users') return json(page(users, u))
    const members = path.match(/^\/roles\/(admin|staff)\/users$/)
    if (members) {
      const ids = roles[members[1] as 'admin' | 'staff']
      return json(page(users.filter((x) => ids.includes(x.id)), u))
    }
    if (path === '/roles/staff') return json(STAFF_ROLE)
    if (/^\/users\/[^/]+\/role-mappings\/realm$/.test(path) && method === 'POST') return new Response(null, { status: 204 })
    return new Response('not found', { status: 404 })
  }) as typeof globalThis.fetch
  return { fetch, requests, tokenCount: () => tokens }
}

function directory(kc: ReturnType<typeof fakeKeycloak>, now: () => number = () => 0) {
  return new KeycloakUserDirectory({
    url: URL_, realm: REALM, clientId: 'ludinator-admin', clientSecret: 's3cret', fetch: kc.fetch, now,
  })
}

describe('KeycloakUserDirectory', () => {
  it('requests a client_credentials token from the realm token endpoint', async () => {
    const kc = fakeKeycloak()
    await directory(kc).listAccounts()
    const tokenReq = kc.requests.find((r) => r.url === TOKEN_URL)!
    expect(tokenReq.method).toBe('POST')
    const form = new URLSearchParams(tokenReq.body!)
    expect(form.get('grant_type')).toBe('client_credentials')
    expect(form.get('client_id')).toBe('ludinator-admin')
    expect(form.get('client_secret')).toBe('s3cret')
    const apiReq = kc.requests.find((r) => r.url.startsWith(ADMIN))!
    expect(apiReq.headers.get('authorization')).toBe('Bearer tok-1')
  })

  it('caches the token until expires_in − 30 s, then requests a new one', async () => {
    let now = 0
    const kc = fakeKeycloak({ expiresIn: 300 })
    const dir = directory(kc, () => now)
    await dir.listAccounts()
    await dir.listAccounts()
    expect(kc.tokenCount()).toBe(1)
    now = 269_000
    await dir.listAccounts()
    expect(kc.tokenCount()).toBe(1)
    now = 270_000
    await dir.listAccounts()
    expect(kc.tokenCount()).toBe(2)
    expect(kc.requests.at(-1)!.headers.get('authorization')).toBe('Bearer tok-2')
  })

  it('pages through users 100 at a time (150 users → 150 accounts)', async () => {
    const users = Array.from({ length: 150 }, (_, i) => ({ id: `u${i}`, username: `user${i}` }))
    const kc = fakeKeycloak({ users })
    const accounts = await directory(kc).listAccounts()
    expect(accounts).toHaveLength(150)
    const userCalls = kc.requests.filter((r) => new URL(r.url).pathname === `/admin/realms/${REALM}/users`)
    expect(userCalls.map((r) => r.url)).toEqual([
      `${ADMIN}/users?briefRepresentation=true&first=0&max=100`,
      `${ADMIN}/users?briefRepresentation=true&first=100&max=100`,
    ])
  })

  it('fetches role members as two paginated lists, not one call per user', async () => {
    const users = Array.from({ length: 120 }, (_, i) => ({ id: `u${i}`, username: `user${i}` }))
    const kc = fakeKeycloak({ users, roles: { staff: users.map((u) => u.id) } })
    const accounts = await directory(kc).listAccounts()
    expect(accounts.every((a) => a.role === 'staff')).toBe(true)
    const roleCalls = kc.requests.filter((r) => r.url.includes('/roles/')).map((r) => r.url)
    expect(roleCalls).toEqual([
      `${ADMIN}/roles/admin/users?first=0&max=100`,
      `${ADMIN}/roles/staff/users?first=0&max=100`,
      `${ADMIN}/roles/staff/users?first=100&max=100`,
    ])
  })

  it('maps roles: admin wins over staff, no role gives null', async () => {
    const kc = fakeKeycloak({
      users: [
        { id: 'a', username: 'boss' },
        { id: 's', username: 'crew' },
        { id: 'n', username: 'visitor' },
      ],
      roles: { admin: ['a'], staff: ['a', 's'] },
    })
    const byId = Object.fromEntries((await directory(kc).listAccounts()).map((a) => [a.id, a.role]))
    expect(byId).toEqual({ a: 'admin', s: 'staff', n: null })
  })

  it('names an account from firstName/lastName, else from username', async () => {
    const kc = fakeKeycloak({
      users: [
        { id: '1', username: 'lmartin', firstName: 'Léa', lastName: 'Martin' },
        { id: '2', username: 'solo' },
        { id: '3', username: 'onlyfirst', firstName: 'Paul' },
      ],
    })
    expect(await directory(kc).listAccounts()).toEqual([
      { id: '1', name: 'Léa Martin', username: 'lmartin', role: null },
      { id: '2', name: 'solo', username: 'solo', role: null },
      { id: '3', name: 'Paul', username: 'onlyfirst', role: null },
    ])
  })

  it('grants staff by posting the role representation to the encoded user role mappings', async () => {
    const kc = fakeKeycloak()
    await directory(kc).grantStaff('a/b')
    expect(kc.requests.some((r) => r.method === 'GET' && r.url === `${ADMIN}/roles/staff`)).toBe(true)
    const post = kc.requests.find((r) => r.url.includes('role-mappings'))!
    expect(post.method).toBe('POST')
    expect(post.url).toBe(`${ADMIN}/users/a%2Fb/role-mappings/realm`)
    expect(post.headers.get('authorization')).toBe('Bearer tok-1')
    expect(post.headers.get('content-type')).toBe('application/json')
    expect(JSON.parse(post.body!)).toEqual([STAFF_ROLE])
  })

  it('encodes the realm in every URL', async () => {
    const kc = fakeKeycloak()
    const dir = new KeycloakUserDirectory({
      url: URL_, realm: 'my realm', clientId: 'c', clientSecret: 's', fetch: kc.fetch, now: () => 0,
    })
    await dir.listAccounts().catch(() => {})
    expect(kc.requests[0].url).toBe(`${URL_}/realms/my%20realm/protocol/openid-connect/token`)
  })

  it('raises DirectoryUnavailableError on a 500 from the API', async () => {
    const kc = fakeKeycloak({ status: (_m, p) => (p.endsWith('/users') ? 500 : undefined) })
    await expect(directory(kc).listAccounts()).rejects.toBeInstanceOf(DirectoryUnavailableError)
  })

  it('raises DirectoryUnavailableError when the token request fails', async () => {
    const kc = fakeKeycloak({ status: (_m, p) => (p.endsWith('/token') ? 401 : undefined) })
    await expect(directory(kc).listAccounts()).rejects.toBeInstanceOf(DirectoryUnavailableError)
  })

  it('raises DirectoryUnavailableError when fetch itself throws', async () => {
    const dir = new KeycloakUserDirectory({
      url: URL_, realm: REALM, clientId: 'c', clientSecret: 's',
      fetch: (async () => { throw new TypeError('connection refused') }) as unknown as typeof fetch,
    })
    await expect(dir.listAccounts()).rejects.toBeInstanceOf(DirectoryUnavailableError)
  })

  it.each(['', '.', '..'])('refuses the id %j before any request', async (id) => {
    const kc = fakeKeycloak()
    await expect(directory(kc).grantStaff(id)).rejects.toBeInstanceOf(UnknownAccountError)
    expect(kc.requests).toHaveLength(0)
  })

  it('raises UnknownAccountError on a 404 from role-mappings', async () => {
    const kc = fakeKeycloak({ status: (m, p) => (m === 'POST' && p.includes('role-mappings') ? 404 : undefined) })
    await expect(directory(kc).grantStaff('ghost')).rejects.toBeInstanceOf(UnknownAccountError)
  })

  it('raises DirectoryUnavailableError on a 500 from role-mappings', async () => {
    const kc = fakeKeycloak({ status: (m, p) => (m === 'POST' && p.includes('role-mappings') ? 500 : undefined) })
    await expect(directory(kc).grantStaff('x')).rejects.toBeInstanceOf(DirectoryUnavailableError)
  })

  it('never puts the secret or the token in error messages', async () => {
    const kc = fakeKeycloak({ status: (_m, p) => (p.endsWith('/users') ? 500 : undefined) })
    const err = (await directory(kc).listAccounts().catch((e: unknown) => e)) as Error
    expect(err.message).toContain('500')
    expect(err.message).not.toContain('s3cret')
    expect(err.message).not.toContain('tok-1')
    expect(err.message).not.toContain('boom')
    expect(err.message).not.toContain('http://')
  })

  const html = () => new Response('<html>proxy</html>', { status: 200, headers: { 'content-type': 'text/html' } })

  it('raises DirectoryUnavailableError on a 2xx non-JSON body from /users', async () => {
    const kc = fakeKeycloak({ respond: (_m, p) => (p.endsWith('/users') ? html() : undefined) })
    const err = await directory(kc).listAccounts().catch((e: unknown) => e)
    expect(err).toBeInstanceOf(DirectoryUnavailableError)
    expect((err as Error).message).toBe(`Keycloak: unexpected response on /admin/realms/${REALM}/users`)
  })

  it('raises DirectoryUnavailableError on a 2xx non-JSON body from the token endpoint', async () => {
    const kc = fakeKeycloak({ respond: (_m, p) => (p.endsWith('/token') ? html() : undefined) })
    await expect(directory(kc).listAccounts()).rejects.toBeInstanceOf(DirectoryUnavailableError)
  })

  it('raises DirectoryUnavailableError on a 2xx non-JSON body from the staff role', async () => {
    const kc = fakeKeycloak({ respond: (m, p) => (m === 'GET' && p.endsWith('/roles/staff') ? html() : undefined) })
    await expect(directory(kc).grantStaff('x')).rejects.toBeInstanceOf(DirectoryUnavailableError)
  })

  it('leaves out service-account users', async () => {
    const kc = fakeKeycloak({
      users: [
        { id: '1', username: 'lea' },
        { id: '2', username: 'service-account-ludinator-admin' },
      ],
    })
    expect((await directory(kc).listAccounts()).map((a) => a.id)).toEqual(['1'])
  })

  it('with exactly 100 users, asks a second page and stops when it is empty', async () => {
    const users = Array.from({ length: 100 }, (_, i) => ({ id: `u${i}`, username: `user${i}` }))
    const kc = fakeKeycloak({ users })
    expect(await directory(kc).listAccounts()).toHaveLength(100)
    const userCalls = kc.requests.filter((r) => new URL(r.url).pathname === `/admin/realms/${REALM}/users`)
    expect(userCalls.map((r) => r.url)).toEqual([
      `${ADMIN}/users?briefRepresentation=true&first=0&max=100`,
      `${ADMIN}/users?briefRepresentation=true&first=100&max=100`,
    ])
  })

  it('raises DirectoryUnavailableError when expires_in is missing', async () => {
    const kc = fakeKeycloak({
      respond: (_m, p) => (p.endsWith('/token') ? Response.json({ access_token: 't', token_type: 'Bearer' }) : undefined),
    })
    await expect(directory(kc).listAccounts()).rejects.toBeInstanceOf(DirectoryUnavailableError)
  })

  it('requests a fresh token for every API request when expires_in ≤ 30 s (nothing is cached)', async () => {
    const kc = fakeKeycloak({ expiresIn: 30 })
    const dir = directory(kc)
    await dir.listAccounts()
    await dir.listAccounts()
    const apiCalls = kc.requests.filter((r) => r.url.startsWith(ADMIN)).length
    expect(apiCalls).toBe(6)
    expect(kc.tokenCount()).toBe(apiCalls)
  })
})
