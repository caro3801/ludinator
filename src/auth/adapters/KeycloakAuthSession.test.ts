import { describe, it, expect } from 'vitest'
import { startKeycloakSession, type KeycloakLike, type AuthConfig } from './KeycloakAuthSession'

const config: AuthConfig = { url: 'http://kc.test', realm: 'ludinator', clientId: 'ludinator-web' }
const NOW = 1_000_000_000_000
const ORIGIN = 'http://app.test'

class FakeKeycloak implements KeycloakLike {
  token?: string = 'access-1'
  tokenParsed?: Record<string, unknown>
  refreshTokenParsed?: { exp?: number } = { exp: NOW / 1000 + 3600 }
  initOptions: unknown
  initResult: Promise<boolean> = Promise.resolve(true)
  updateCalls: number[] = []
  updateResult: () => Promise<boolean> = () => Promise.resolve(false)
  loginCalls = 0
  logoutCalls: unknown[] = []

  constructor(claims: Record<string, unknown>) { this.tokenParsed = claims }
  init(options: unknown): Promise<boolean> { this.initOptions = options; return this.initResult }
  updateToken(minValidity: number): Promise<boolean> { this.updateCalls.push(minValidity); return this.updateResult() }
  login(): Promise<void> { this.loginCalls++; return Promise.resolve() }
  logout(options?: { redirectUri?: string }): Promise<void> { this.logoutCalls.push(options); return Promise.resolve() }
}

const adminClaims = { sub: 'u1', name: 'Camille Admin', realm_access: { roles: ['admin'] } }
const visitorClaims = { sub: 'u3', name: 'Visiteur', realm_access: { roles: ['default-roles-ludinator'] } }

function start(kc: FakeKeycloak, fetchConfig: () => Promise<AuthConfig> = () => Promise.resolve(config)) {
  const created: AuthConfig[] = []
  const result = startKeycloakSession({
    fetchConfig,
    createKeycloak: (c) => { created.push(c); return kc },
    now: () => NOW,
    origin: () => ORIGIN,
  })
  return { result, created }
}

async function ready(kc: FakeKeycloak) {
  const r = await start(kc).result
  if (r.kind !== 'ready') throw new Error(`expected ready, got ${r.kind}`)
  return r.session
}

describe('startKeycloakSession', () => {
  it('is ready with the current user from the access token', async () => {
    const kc = new FakeKeycloak(adminClaims)
    const { result, created } = start(kc)
    const r = await result
    expect(r.kind).toBe('ready')
    if (r.kind !== 'ready') return
    expect(r.session.user).toEqual({ id: 'u1', name: 'Camille Admin', role: 'admin' })
    expect(created).toEqual([config])
    expect(kc.initOptions).toEqual({ onLoad: 'login-required', pkceMethod: 'S256', checkLoginIframe: false })
  })

  it('reports no-role for an account without role, with a logout back to /', async () => {
    const kc = new FakeKeycloak(visitorClaims)
    const r = await start(kc).result
    expect(r.kind).toBe('no-role')
    if (r.kind !== 'no-role') return
    await r.logout()
    expect(kc.logoutCalls).toEqual([{ redirectUri: 'http://app.test/' }])
  })

  it('is unreachable when the config cannot be fetched', async () => {
    const kc = new FakeKeycloak(adminClaims)
    const r = await start(kc, () => Promise.reject(new Error('offline'))).result
    expect(r).toEqual({ kind: 'unreachable' })
    expect(kc.loginCalls).toBe(0)
  })

  it('is unreachable when init rejects', async () => {
    const kc = new FakeKeycloak(adminClaims)
    kc.initResult = Promise.reject(new Error('kc down'))
    expect(await start(kc).result).toEqual({ kind: 'unreachable' })
    expect(kc.loginCalls).toBe(0)
  })

  it('is unreachable when init resolves without authentication (no redirect loop)', async () => {
    const kc = new FakeKeycloak(adminClaims)
    kc.initResult = Promise.resolve(false)
    expect(await start(kc).result).toEqual({ kind: 'unreachable' })
    expect(kc.loginCalls).toBe(0)
  })
})

describe('default config fetch', () => {
  const realFetch = globalThis.fetch
  async function withFetch(impl: () => Promise<Response>) {
    globalThis.fetch = (() => impl()) as unknown as typeof fetch
    try {
      return await startKeycloakSession({ createKeycloak: () => new FakeKeycloak(adminClaims), now: () => NOW, origin: () => ORIGIN })
    } finally {
      globalThis.fetch = realFetch
    }
  }

  it('reads /auth-config.json', async () => {
    let url: unknown
    globalThis.fetch = ((u: unknown) => { url = u; return Promise.resolve(new Response(JSON.stringify(config))) }) as unknown as typeof fetch
    try {
      const r = await startKeycloakSession({ createKeycloak: () => new FakeKeycloak(adminClaims), now: () => NOW, origin: () => ORIGIN })
      expect(r.kind).toBe('ready')
      expect(url).toBe('/auth-config.json')
    } finally {
      globalThis.fetch = realFetch
    }
  })

  it('is unreachable on a non-OK response', async () => {
    expect(await withFetch(() => Promise.resolve(new Response('nope', { status: 502 })))).toEqual({ kind: 'unreachable' })
  })

  it('is unreachable on malformed config', async () => {
    expect(await withFetch(() => Promise.resolve(new Response('not json')))).toEqual({ kind: 'unreachable' })
    expect(await withFetch(() => Promise.resolve(new Response(JSON.stringify({ url: 'x' }))))).toEqual({ kind: 'unreachable' })
  })
})

describe('KeycloakAuthSession', () => {
  it('getToken refreshes with a 30 s margin and returns the current token', async () => {
    const kc = new FakeKeycloak(adminClaims)
    const session = await ready(kc)
    kc.updateResult = () => { kc.token = 'access-2'; return Promise.resolve(true) }
    expect(await session.getToken()).toBe('access-2')
    expect(kc.updateCalls).toEqual([30])
  })

  it('getToken logs in again and rejects when the refresh token itself has expired', async () => {
    const kc = new FakeKeycloak(adminClaims)
    const session = await ready(kc)
    kc.refreshTokenParsed = { exp: NOW / 1000 - 1 }
    kc.updateResult = () => Promise.reject(new Error('refresh failed'))
    await expect(session.getToken()).rejects.toThrow()
    expect(kc.loginCalls).toBe(1)
  })

  it('getToken rejects without login when the refresh fails for another reason (network)', async () => {
    const kc = new FakeKeycloak(adminClaims)
    const session = await ready(kc)
    kc.updateResult = () => Promise.reject(new Error('network'))
    await expect(session.getToken()).rejects.toThrow()
    expect(kc.loginCalls).toBe(0)
  })

  it('logout redirects to /', async () => {
    const kc = new FakeKeycloak(adminClaims)
    const session = await ready(kc)
    await session.logout()
    expect(kc.logoutCalls).toEqual([{ redirectUri: 'http://app.test/' }])
  })
})
