import type { CurrentUser } from '../domain/CurrentUser'

/** An identified user with a role, able to supply a fresh access token. */
export interface AuthSession {
  readonly user: CurrentUser
  /** A valid access token; rejects if it cannot be obtained right now. */
  getToken(): Promise<string>
  logout(): Promise<void>
}

export type AuthStart =
  | { kind: 'ready'; session: AuthSession }
  | { kind: 'no-role'; name: string; logout(): Promise<void> }
  | { kind: 'unreachable' }
