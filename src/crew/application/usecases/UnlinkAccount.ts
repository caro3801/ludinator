import { AccountUnlinked } from '../../domain/events'
import { ValidationError } from '../../domain/errors/ValidationError'
import type { AccountLink } from '../../domain/accounts/AccountLink'

interface UnlinkAccountParams {
  accountId: string
  accountLinks: readonly AccountLink[]
}

export class UnlinkAccount {
  execute({ accountId, accountLinks }: UnlinkAccountParams): AccountUnlinked {
    if (!accountLinks.some(l => l.accountId === accountId)) {
      throw new ValidationError(`Account not linked: ${accountId}`)
    }
    return new AccountUnlinked({ accountId })
  }
}
