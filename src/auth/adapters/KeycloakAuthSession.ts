import Keycloak from 'keycloak-js'
import { currentUserFromClaims, type CurrentUser } from '../domain/CurrentUser'
import { displayNameFromClaims } from '../../shared/auth/displayName'
import type { AuthSession, AuthStart } from '../ports/AuthSession'

export interface AuthConfig {
  url: string
  realm: string
  clientId: string
}

/** The subset of keycloak-js this adapter relies on (lets tests inject a fake). */
export interface KeycloakLike {
  token?: string
  tokenParsed?: unknown
  refreshTokenParsed?: { exp?: number }
  init(options: { onLoad: 'login-required'; pkceMethod: 'S256'; checkLoginIframe: boolean }): Promise<boolean>
  login(options?: { action?: string; redirectUri?: string }): Promise<void>
  logout(options?: { redirectUri?: string }): Promise<void>
  updateToken(minValidity: number): Promise<boolean>
}

export interface KeycloakSessionDeps {
  fetchConfig?: () => Promise<AuthConfig>
  createKeycloak?: (config: AuthConfig) => KeycloakLike
  /** Checks Keycloak answers before init; rejects when it cannot be reached. */
  probe?: (config: AuthConfig) => Promise<void>
  /** Maximum wait for the probe (default 5 s). */
  probeTimeoutMs?: number
  /** Maximum wait for `init` (default 15 s). */
  initTimeoutMs?: number
  /** Current time in ms (injectable for tests). */
  now?: () => number
  /** Origin used to build the post-logout redirect (injectable for tests). */
  origin?: () => string
}

/** Seconds of validity the access token must still have, otherwise it is refreshed. */
const MIN_VALIDITY_SECONDS = 30
/** Keycloak required action that registers a passwordless passkey (enabled in the realm). */
const PASSKEY_ACTION = 'webauthn-register-passwordless'
const PROBE_TIMEOUT_MS = 5_000
const INIT_TIMEOUT_MS = 15_000

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value !== ''
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms)
    promise.then(
      (value) => { clearTimeout(timer); resolve(value) },
      (error: unknown) => { clearTimeout(timer); reject(error) },
    )
  })
}

function isAuthConfig(value: unknown): value is AuthConfig {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return nonEmptyString(v.url) && nonEmptyString(v.realm) && nonEmptyString(v.clientId)
}

async function fetchAuthConfig(): Promise<AuthConfig> {
  const response = await fetch('/auth-config.json')
  if (!response.ok) throw new Error(`auth config: HTTP ${response.status}`)
  const body: unknown = await response.json()
  if (!isAuthConfig(body)) throw new Error('auth config: malformed')
  return body
}

/**
 * keycloak-js with `login-required` and no stored tokens redirects to Keycloak and never settles,
 * so an unreachable server would end on the browser's error page. Probe it first: an opaque
 * (no-cors) response is enough, only a network failure or the timeout matters.
 */
async function probeKeycloak(config: AuthConfig): Promise<void> {
  const url = `${config.url}/realms/${encodeURIComponent(config.realm)}/.well-known/openid-configuration`
  await fetch(url, { mode: 'no-cors', signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) })
}

function createKeycloak(config: AuthConfig): KeycloakLike {
  return new Keycloak(config)
}

class KeycloakAuthSession implements AuthSession {
  constructor(
    readonly user: CurrentUser,
    private readonly kc: KeycloakLike,
    private readonly now: () => number,
    private readonly origin: () => string,
  ) {}

  async getToken(): Promise<string> {
    try {
      await this.kc.updateToken(MIN_VALIDITY_SECONDS)
    } catch (error) {
      // Only send the user back to the login page when the SSO session itself is over;
      // any other failure (network, offline) is transient and the caller retries later.
      // login() navigates away and its promise never settles: fire it, then reject.
      if (this.refreshTokenExpired()) void this.kc.login()
      throw error instanceof Error ? error : new Error('token refresh failed')
    }
    if (!this.kc.token) throw new Error('no access token')
    return this.kc.token
  }

  logout(): Promise<void> {
    return logoutToHome(this.kc, this.origin)
  }

  addPasskey(): Promise<void> {
    return this.kc.login({ action: PASSKEY_ACTION, redirectUri: location.href })
  }

  private refreshTokenExpired(): boolean {
    // No refresh token (or no expiry) means there is nothing left to refresh with.
    const exp = this.kc.refreshTokenParsed?.exp
    return typeof exp !== 'number' || exp * 1000 <= this.now()
  }
}

function logoutToHome(kc: KeycloakLike, origin: () => string): Promise<void> {
  return kc.logout({ redirectUri: origin() + '/' })
}

/**
 * Reads `/auth-config.json`, then initialises Keycloak with `login-required`.
 * Never loops on redirects: any failure to reach the config or Keycloak yields `unreachable`.
 * Keycloak is probed before `init` (see `probeKeycloak`), and `init` is bounded by a timeout.
 * With `login-required`, keycloak-js redirects before `init` resolves when the user is not
 * logged in, so `init` resolving to `false` is unexpected and is also treated as `unreachable`.
 */
export async function startKeycloakSession(deps: KeycloakSessionDeps = {}): Promise<AuthStart> {
  const fetchConfig = deps.fetchConfig ?? fetchAuthConfig
  const create = deps.createKeycloak ?? createKeycloak
  const now = deps.now ?? Date.now
  const origin = deps.origin ?? (() => location.origin)
  const probe = deps.probe ?? probeKeycloak
  const probeTimeoutMs = deps.probeTimeoutMs ?? PROBE_TIMEOUT_MS
  const initTimeoutMs = deps.initTimeoutMs ?? INIT_TIMEOUT_MS

  let kc: KeycloakLike
  try {
    const config = await fetchConfig()
    await withTimeout(probe(config), probeTimeoutMs)
    kc = create(config)
    const authenticated = await withTimeout(
      kc.init({ onLoad: 'login-required', pkceMethod: 'S256', checkLoginIframe: false }),
      initTimeoutMs,
    )
    if (!authenticated) return { kind: 'unreachable' }
  } catch {
    return { kind: 'unreachable' }
  }

  // Roles live in the access token (realm_access), not the ID token.
  const user = currentUserFromClaims(kc.tokenParsed)
  if (user === null) {
    const claims = (kc.tokenParsed ?? {}) as { sub?: unknown; name?: unknown; preferred_username?: unknown }
    const sub = typeof claims.sub === 'string' ? claims.sub : ''
    const name = displayNameFromClaims({ ...claims, sub })
    return { kind: 'no-role', id: sub, name, logout: () => logoutToHome(kc, origin) }
  }
  return { kind: 'ready', session: new KeycloakAuthSession(user, kc, now, origin) }
}
