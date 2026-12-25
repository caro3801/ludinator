import type { CurrentUser } from '../domain/CurrentUser'
import type { AuthSession } from '../ports/AuthSession'

/**
 * TESTS ONLY. Never import this from shipped code: there is no identification
 * bypass in production or dev (dev uses the Keycloak Docker container).
 */
export class FakeAuthSession implements AuthSession {
  logoutCalls = 0
  addPasskeyCalls = 0

  constructor(readonly user: CurrentUser, private readonly token = 'fake-token') {}

  getToken(): Promise<string> {
    return Promise.resolve(this.token)
  }

  addPasskey(): Promise<void> {
    this.addPasskeyCalls++
    return Promise.resolve()
  }

  logout(): Promise<void> {
    this.logoutCalls++
    return Promise.resolve()
  }
}
