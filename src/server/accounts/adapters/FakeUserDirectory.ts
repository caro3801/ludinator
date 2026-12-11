import { UnknownAccountError, type DirectoryAccount, type UserDirectory } from '../ports/UserDirectory'

/** In-memory `UserDirectory` for tests. */
export class FakeUserDirectory implements UserDirectory {
  private readonly accounts: DirectoryAccount[]

  constructor(accounts: DirectoryAccount[] = []) {
    this.accounts = accounts.map((a) => ({ ...a }))
  }

  async listAccounts(): Promise<DirectoryAccount[]> {
    return this.accounts.map((a) => ({ ...a }))
  }

  async grantStaff(accountId: string): Promise<void> {
    const account = this.accounts.find((a) => a.id === accountId)
    if (!account) throw new UnknownAccountError()
    if (account.role === null) account.role = 'staff'
  }
}
