import type { ToastOptions } from '../../design-system/components/DsToaster'
import { withReason } from '../text/withReason'

interface Deps<Item> {
  send(action: string, payload: unknown): Promise<unknown>
  toast(options: ToastOptions): void
  /** Called whenever the set of hidden items changes. */
  changed(): void
  /** The command that deletes the item, built when the toast closes. */
  command(item: Item): { action: string; payload: unknown }
  /** User-facing reason of a refusal, or null to stay silent (e.g. offline). */
  refusal(err: unknown): string | null
}

/**
 * Deletions announced by an « Annuler » toast. The item is hidden at once; the command is sent when the
 * toast closes for any reason other than « Annuler » (action toasts never time out, WCAG 2.2.1).
 */
export class PendingDeletions<Item extends { kind: string; id: string }> {
  private readonly hiddenByKind = new Map<string, Set<string>>()

  /** Items whose toast is still open (neither cancelled nor sent), each with its `refused` text. */
  private readonly waiting = new Map<Item, string>()

  constructor(private readonly deps: Deps<Item>) {}

  hidden(kind: Item['kind']): ReadonlySet<string> {
    return this.setOf(kind)
  }

  /**
   * `refused` names the item for a refusal (« Poste « Bar » non supprimé »): it shows late, maybe right after
   * the toast of another deletion, and is written now because the item may be gone by then.
   */
  request(item: Item, message: string, refused: string): void {
    this.setOf(item.kind).add(item.id)
    this.waiting.set(item, refused)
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
    for (const item of [...this.waiting.keys()]) this.commit(item)
  }

  private setOf(kind: string): Set<string> {
    let set = this.hiddenByKind.get(kind)
    if (!set) this.hiddenByKind.set(kind, set = new Set())
    return set
  }

  private restore(item: Item): void {
    this.setOf(item.kind).delete(item.id)
    this.deps.changed()
  }

  private commit(item: Item): void {
    const refused = this.waiting.get(item)
    if (refused === undefined) return
    this.waiting.delete(item)
    const { action, payload } = this.deps.command(item)
    this.deps.send(action, payload).catch(err => {
      this.restore(item)
      const reason = this.deps.refusal(err)
      // Waits: replacing the « Annuler » of a later deletion would send that one.
      if (reason !== null) this.deps.toast({ message: withReason(refused, reason), waitForAction: true })
    })
  }
}
