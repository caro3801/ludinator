import type { Role } from '../../../shared/auth/role'

export interface DirectoryAccount {
  id: string
  /** `firstName lastName` when present, otherwise `username`. */
  name: string
  username: string
  /**
   * `admin` if the account has the realm role admin, else `staff` if it has staff, else null.
   * Read from direct realm-role mappings only: a role granted through a group or a composite
   * role shows as `null`.
   */
  role: Role | null
}

export interface UserDirectory {
  listAccounts(): Promise<DirectoryAccount[]>
  /** Rejects with `UnknownAccountError` if the account does not exist. */
  grantStaff(accountId: string): Promise<void>
}

/** The directory could not be reached or answered with an error. */
export class DirectoryUnavailableError extends Error {
  constructor(message = 'directory-unavailable') {
    super(message)
    this.name = 'DirectoryUnavailableError'
  }
}

/** The account does not exist in the directory. */
export class UnknownAccountError extends Error {
  constructor() {
    super('unknown-account')
    this.name = 'UnknownAccountError'
  }
}
