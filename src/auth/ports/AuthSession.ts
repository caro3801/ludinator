import type { CurrentUser } from '../domain/CurrentUser'

/** An identified user with a role, able to supply a fresh access token. */
export interface AuthSession {
  readonly user: CurrentUser
  /** A valid access token; rejects if it cannot be obtained right now. */
  getToken(): Promise<string>
  logout(): Promise<void>
  /** Sends the user to Keycloak to register a passkey; navigates away, so it does not settle in practice. */
  addPasskey(): Promise<void>
}

export type AuthStart =
  | { kind: 'ready'; session: AuthSession }
  /** `id`: the account's `sub` ('' if the token has none), which keys its offline queue. */
  | { kind: 'no-role'; id: string; name: string; logout(): Promise<void> }
  | { kind: 'unreachable' }
