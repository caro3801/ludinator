import type { Role } from '../../shared/auth/role'

export interface Account {
  id: string
  name: string
  username: string
  role: Role | null
}

export interface AccountsApi {
  list(): Promise<Account[]>
  grantStaff(accountId: string): Promise<void>
}

/** `status` is the HTTP status, or 0 when the server could not be reached. */
export class AccountsApiError extends Error {
  constructor(readonly status: number, message?: string) {
    super(message ?? `accounts request failed (${status})`)
    this.name = 'AccountsApiError'
  }
}
