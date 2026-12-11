import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import type { PendingIds } from '../../../application/planning/withoutPending'
import { refusalMessage } from './refusals'

export type DeletionItem =
  | { kind: 'post'; id: string }
  | { kind: 'slot'; id: string; postId: string }
  | { kind: 'volunteer'; id: string }

export interface DeletionRequester {
  request(item: DeletionItem, message: string): void
}

interface Deps {
  send(action: string, payload: unknown): Promise<unknown>
  toast(options: ToastOptions): void
  /** Called whenever the set of hidden items changes. */
  changed(): void
}

/**
 * Deletions announced by an « Annuler » toast. The item is hidden at once; the command is sent when the
 * toast closes for any reason other than « Annuler » (action toasts never time out, WCAG 2.2.1).
 */
export class PendingDeletions implements DeletionRequester, PendingIds {
  readonly posts = new Set<string>()
  readonly slots = new Set<string>()
  readonly volunteers = new Set<string>()

  /** Items whose toast is still open (neither cancelled nor sent). */
  private readonly waiting = new Set<DeletionItem>()

  constructor(private readonly deps: Deps) {}

  request(item: DeletionItem, message: string): void {
    this.setOf(item).add(item.id)
    this.waiting.add(item)
    this.deps.changed()
    this.deps.toast({
      message,
      actionLabel: 'Annuler',
      onAction: () => { if (this.waiting.delete(item)) this.restore(item) },
      onClose: reason => { if (reason !== 'action') this.commit(item) },
    })
  }

  /**
   * Sends every deletion still waiting for its toast (the page is being left: the toaster never closes).
   * `send` writes to the persisted offline queue at once, which replays on the next load.
   */
  commitAll(): void {
    for (const item of [...this.waiting]) this.commit(item)
  }

  private setOf(item: DeletionItem): Set<string> {
    return item.kind === 'post' ? this.posts : item.kind === 'slot' ? this.slots : this.volunteers
  }

  private restore(item: DeletionItem): void {
    this.setOf(item).delete(item.id)
    this.deps.changed()
  }

  private commit(item: DeletionItem): void {
    if (!this.waiting.delete(item)) return
    const sent = item.kind === 'post'
      ? this.deps.send('DeletePost', { postId: item.id })
      : item.kind === 'slot'
        ? this.deps.send('RemoveSlotFromPost', { postId: item.postId, slotId: item.id })
        : this.deps.send('DeleteVolunteer', { volunteerId: item.id })
    sent.catch(err => {
      this.restore(item)
      const message = refusalMessage(err)
      if (message !== null) this.deps.toast({ message })
    })
  }
}
