import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import { PendingDeletions as GenericPendingDeletions } from '../../../../shared/ui/pendingDeletions'
import type { PendingIds } from '../../../application/planning/withoutPending'
import { refusalMessage } from './refusals'

export type DeletionItem =
  | { kind: 'post'; id: string }
  | { kind: 'slot'; id: string; postId: string }
  | { kind: 'volunteer'; id: string }

export interface DeletionRequester {
  /** `refused` names the item if the server refuses: « Poste « Bar » non supprimé ». */
  request(item: DeletionItem, message: string, refused: string): void
}

interface Deps {
  send(action: string, payload: unknown): Promise<unknown>
  toast(options: ToastOptions): void
  /** Called whenever the set of hidden items changes. */
  changed(): void
}

function command(item: DeletionItem): { action: string; payload: unknown } {
  switch (item.kind) {
    case 'post': return { action: 'DeletePost', payload: { postId: item.id } }
    case 'slot': return { action: 'RemoveSlotFromPost', payload: { postId: item.postId, slotId: item.id } }
    case 'volunteer': return { action: 'DeleteVolunteer', payload: { volunteerId: item.id } }
  }
}

/** Crew's three kinds of announced deletions, on top of the shared generic helper. */
export class PendingDeletions implements DeletionRequester, PendingIds {
  private readonly inner: GenericPendingDeletions<DeletionItem>

  constructor(deps: Deps) {
    this.inner = new GenericPendingDeletions<DeletionItem>({ ...deps, command, refusal: refusalMessage })
  }

  get posts(): ReadonlySet<string> { return this.inner.hidden('post') }
  get slots(): ReadonlySet<string> { return this.inner.hidden('slot') }
  get volunteers(): ReadonlySet<string> { return this.inner.hidden('volunteer') }

  request(item: DeletionItem, message: string, refused: string): void { this.inner.request(item, message, refused) }
  commitAll(): void { this.inner.commitAll() }
}
