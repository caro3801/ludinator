import Keycloak from 'keycloak-js'
import { currentUserFromClaims, type CurrentUser } from '../domain/CurrentUser'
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
  onTokenExpired?: () => void
  init(options: { onLoad: 'login-required'; pkceMethod: 'S256'; checkLoginIframe: boolean }): Promise<boolean>
  login(): Promise<void>
  logout(options?: { redirectUri?: string }): Promise<void>
  updateToken(minValidity: number): Promise<boolean>
}

export interface KeycloakSessionDeps {
  fetchConfig?: () => Promise<AuthConfig>
  createKeycloak?: (config: AuthConfig) => KeycloakLike
  /** Current time in ms (injectable for tests). */
  now?: () => number
  /** Origin used to build the post-logout redirect (injectable for tests). */
  origin?: () => string
}

/** Seconds of validity the access token must still have, otherwise it is refreshed. */
const MIN_VALIDITY_SECONDS = 30

function isAuthConfig(value: unknown): value is AuthConfig {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return typeof v.url === 'string' && typeof v.realm === 'string' && typeof v.clientId === 'string'
}

async function fetchAuthConfig(): Promise<AuthConfig> {
  const response = await fetch('/auth-config.json')
  if (!response.ok) throw new Error(`auth config: HTTP ${response.status}`)
  const body: unknown = await response.json()
  if (!isAuthConfig(body)) throw new Error('auth config: malformed')
  return body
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
      if (this.refreshTokenExpired()) await this.kc.login()
      throw error instanceof Error ? error : new Error('token refresh failed')
    }
    if (!this.kc.token) throw new Error('no access token')
    return this.kc.token
  }

  logout(): Promise<void> {
    return logoutToHome(this.kc, this.origin)
  }

  private refreshTokenExpired(): boolean {
    const exp = this.kc.refreshTokenParsed?.exp
    return typeof exp === 'number' && exp * 1000 <= this.now()
  }
}

function logoutToHome(kc: KeycloakLike, origin: () => string): Promise<void> {
  return kc.logout({ redirectUri: origin() + '/' })
}

/**
 * Reads `/auth-config.json`, then initialises Keycloak with `login-required`.
 * Never loops on redirects: any failure to reach the config or Keycloak yields `unreachable`.
 * With `login-required`, keycloak-js redirects before `init` resolves when the user is not
 * logged in, so `init` resolving to `false` is unexpected and is also treated as `unreachable`.
 */
export async function startKeycloakSession(deps: KeycloakSessionDeps = {}): Promise<AuthStart> {
  const fetchConfig = deps.fetchConfig ?? fetchAuthConfig
  const create = deps.createKeycloak ?? createKeycloak
  const now = deps.now ?? Date.now
  const origin = deps.origin ?? (() => location.origin)

  let kc: KeycloakLike
  try {
    const config = await fetchConfig()
    kc = create(config)
    const authenticated = await kc.init({ onLoad: 'login-required', pkceMethod: 'S256', checkLoginIframe: false })
    if (!authenticated) return { kind: 'unreachable' }
  } catch {
    return { kind: 'unreachable' }
  }

  // Roles live in the access token (realm_access), not the ID token.
  const user = currentUserFromClaims(kc.tokenParsed)
  if (user === null) return { kind: 'no-role', logout: () => logoutToHome(kc, origin) }
  return { kind: 'ready', session: new KeycloakAuthSession(user, kc, now, origin) }
}
