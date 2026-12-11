import { describe, expect, test } from 'bun:test'
import { createAccountsRoutes } from './accountsRoutes'
import { FakeUserDirectory } from './adapters/FakeUserDirectory'
import {
  DirectoryUnavailableError,
  UnknownAccountError,
  type DirectoryAccount,
  type UserDirectory,
} from './ports/UserDirectory'
import type { TokenVerifier } from '../auth/ports/TokenVerifier'

const NOW = 1_700_000_000_000
const exp = (offsetSec: number) => NOW / 1000 + offsetSec

const claimsByToken: Record<string, unknown> = {
  admin: { sub: 'a1', preferred_username: 'ada', realm_access: { roles: ['admin'] }, exp: exp(600) },
  staff: { sub: 's1', preferred_username: 'sam', realm_access: { roles: ['staff'] }, exp: exp(600) },
  norole: { sub: 'v1', preferred_username: 'vic', realm_access: { roles: [] }, exp: exp(600) },
  expired: { sub: 'a1', preferred_username: 'ada', realm_access: { roles: ['admin'] }, exp: exp(-5) },
}

const verifier: TokenVerifier = {
  async verify(token) {
    if (token in claimsByToken) return claimsByToken[token]
    throw new Error('bad')
  },
}

const accounts: DirectoryAccount[] = [
  { id: 'k1', name: 'Alice A', username: 'alice', role: null },
  { id: 'k2', name: 'Bob B', username: 'bob', role: 'staff' },
]

class SpyDirectory implements UserDirectory {
  calls = 0
  constructor(private readonly inner: UserDirectory) {}
  async listAccounts() { this.calls++; return this.inner.listAccounts() }
  async grantStaff(id: string) { this.calls++; return this.inner.grantStaff(id) }
}

function setup(directory: UserDirectory | null = new FakeUserDirectory(accounts)) {
  const spy = directory === null ? null : new SpyDirectory(directory)
  const handle = createAccountsRoutes({ verifier, directory: spy, now: () => NOW })
  return { spy, handle }
}

const req = (method: string, path: string, auth?: string) =>
  new Request(`http://localhost${path}`, { method, headers: auth === undefined ? {} : { Authorization: auth } })

describe('accountsRoutes', () => {
  test('returns null for URLs that are not its own', async () => {
    const { handle } = setup()
    expect(await handle(req('GET', '/admin.html'))).toBeNull()
    expect(await handle(req('GET', '/admin/accountsfoo'))).toBeNull()
    expect(await handle(req('GET', '/'))).toBeNull()
  })

  test('no Authorization header: 401, directory not called, no-store', async () => {
    const { handle, spy } = setup()
    const res = (await handle(req('GET', '/admin/accounts')))!
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'unauthenticated' })
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(spy!.calls).toBe(0)
  })

  test.each([['Basic abc'], ['Bearer '], ['Bearer'], ['Bearer nope'], ['Bearer expired']])('bad credentials %p: 401', async (auth) => {
    const { handle, spy } = setup()
    const res = (await handle(req('GET', '/admin/accounts', auth)))!
    expect(res.status).toBe(401)
    expect(spy!.calls).toBe(0)
  })

  test('Bearer scheme is case-insensitive', async () => {
    const { handle } = setup()
    expect((await handle(req('GET', '/admin/accounts', 'bearer admin')))!.status).toBe(200)
  })

  test('staff token: 403, directory not called', async () => {
    const { handle, spy } = setup()
    const res = (await handle(req('GET', '/admin/accounts', 'Bearer staff')))!
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'forbidden' })
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(spy!.calls).toBe(0)
  })

  test('valid token without role: 403', async () => {
    const { handle } = setup()
    expect((await handle(req('GET', '/admin/accounts', 'Bearer norole')))!.status).toBe(403)
  })

  test('admin GET: 200 with the list', async () => {
    const { handle } = setup()
    const res = (await handle(req('GET', '/admin/accounts', 'Bearer admin')))!
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ accounts })
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  test('admin POST staff: 204 and the directory reflects it', async () => {
    const fake = new FakeUserDirectory(accounts)
    const { handle } = setup(fake)
    const res = (await handle(req('POST', '/admin/accounts/k1/staff', 'Bearer admin')))!
    expect(res.status).toBe(204)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect((await fake.listAccounts()).find((a) => a.id === 'k1')!.role).toBe('staff')
  })

  test('the id segment is URL-decoded', async () => {
    const seen: string[] = []
    const dir: UserDirectory = { listAccounts: async () => [], grantStaff: async (id) => { seen.push(id) } }
    const { handle } = setup(dir)
    await handle(req('POST', '/admin/accounts/a%20b%2Fc/staff', 'Bearer admin'))
    expect(seen).toEqual(['a b/c'])
  })

  test('malformed percent-encoding: 404', async () => {
    const { handle } = setup()
    expect((await handle(req('POST', '/admin/accounts/%E0%A4%A/staff', 'Bearer admin')))!.status).toBe(404)
  })

  test('dot-segment ids are refused with 404 and never reach the directory', async () => {
    const { handle, spy } = setup()
    for (const id of ['%2e%2e', '%2E%2E', '%2e', '%2E%2e']) {
      // The URL parser may already normalize the segment away (null: not our route); never a grant.
      const res = await handle(req('POST', `/admin/accounts/${id}/staff`, 'Bearer admin'))
      expect(res === null || res.status === 404).toBe(true)
    }
    expect(spy!.calls).toBe(0)
  })

  test('over-long token: 401', async () => {
    const { handle, spy } = setup()
    expect((await handle(req('GET', '/admin/accounts', `Bearer ${'a'.repeat(16 * 1024 + 1)}`)))!.status).toBe(401)
    expect(spy!.calls).toBe(0)
  })

  test('401 carries WWW-Authenticate: Bearer, 403 does not', async () => {
    const { handle } = setup()
    expect((await handle(req('GET', '/admin/accounts')))!.headers.get('WWW-Authenticate')).toBe('Bearer')
    expect((await handle(req('GET', '/admin/accounts', 'Bearer nope')))!.headers.get('WWW-Authenticate')).toBe('Bearer')
    expect((await handle(req('GET', '/admin/accounts', 'Bearer staff')))!.headers.get('WWW-Authenticate')).toBeNull()
  })

  test('empty id or extra segments: 404 (after auth)', async () => {
    const { handle, spy } = setup()
    expect((await handle(req('POST', '/admin/accounts//staff', 'Bearer admin')))!.status).toBe(404)
    expect((await handle(req('POST', '/admin/accounts/k1/staff/x', 'Bearer admin')))!.status).toBe(404)
    expect((await handle(req('POST', '/admin/accounts/k1', 'Bearer admin')))!.status).toBe(404)
    expect((await handle(req('GET', '/admin/accounts/', 'Bearer admin')))!.status).toBe(404)
    expect((await handle(req('POST', '/admin/accounts/k1/staff/x')))!.status).toBe(401)
    expect(spy!.calls).toBe(0)
  })

  test('directory null: 503', async () => {
    const { handle } = setup(null)
    const res = (await handle(req('GET', '/admin/accounts', 'Bearer admin')))!
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: 'unavailable' })
  })

  test('directory null still refuses non-admins first', async () => {
    const { handle } = setup(null)
    expect((await handle(req('GET', '/admin/accounts')))!.status).toBe(401)
    expect((await handle(req('GET', '/admin/accounts', 'Bearer staff')))!.status).toBe(403)
  })

  test('DirectoryUnavailableError: 502', async () => {
    const dir: UserDirectory = {
      listAccounts: async () => { throw new DirectoryUnavailableError() },
      grantStaff: async () => { throw new DirectoryUnavailableError() },
    }
    const { handle } = setup(dir)
    for (const [m, p] of [['GET', '/admin/accounts'], ['POST', '/admin/accounts/k1/staff']]) {
      const res = (await handle(req(m, p, 'Bearer admin')))!
      expect(res.status).toBe(502)
      expect(await res.json()).toEqual({ error: 'directory' })
      expect(res.headers.get('Cache-Control')).toBe('no-store')
    }
  })

  test('UnknownAccountError: 404', async () => {
    const { handle } = setup()
    const res = (await handle(req('POST', '/admin/accounts/zzz/staff', 'Bearer admin')))!
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'not-found' })
  })

  test('unexpected directory error: 500 without leaking', async () => {
    const dir: UserDirectory = { listAccounts: async () => { throw new Error('secret-stuff') }, grantStaff: async () => {} }
    const { handle } = setup(dir)
    const res = (await handle(req('GET', '/admin/accounts', 'Bearer admin')))!
    expect(res.status).toBe(500)
    expect(await res.text()).not.toContain('secret-stuff')
  })

  test('unexpected method: 405 with no-store, after auth', async () => {
    const { handle } = setup()
    const res = (await handle(req('DELETE', '/admin/accounts', 'Bearer admin')))!
    expect(res.status).toBe(405)
    expect(await res.json()).toEqual({ error: 'method' })
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect((await handle(req('GET', '/admin/accounts/k1/staff', 'Bearer admin')))!.status).toBe(405)
    expect((await handle(req('DELETE', '/admin/accounts')))!.status).toBe(401)
  })
})
