import { normalizeName } from '../../../shared/text/normalizeName'

interface Named { readonly id: string; readonly name: string }

export interface Found<C> { creation: C; id: string }

interface Entry<C> {
  creation: C
  /** Ids that cannot be what was created. */
  known: Set<string>
  agreed: boolean
}

/**
 * Creations (people, posts) sent and not yet found in a state: the server's agreement carries no id, and
 * comes before the state holding what was created. To be given every state received.
 * - Only an agreed creation is looked for: same name, id not received by the time of the agreement. So a
 *   namesake created by someone else meanwhile is never taken for it.
 * - `{ duplicate: true }`: it had already run (connection lost before the answer) and no state follows: it is
 *   looked for in the state already received, among the ids unknown when it was sent.
 * - More candidates than creations of that name: none is trusted.
 */
export class AwaitedCreations<C extends { readonly name: string }> {
  /** Every id received so far: something hidden by a pending deletion, then restored, is not new. */
  private readonly seen = new Set<string>()
  private items: readonly Named[] = []
  /** Oldest first: the server runs the commands in the order they were sent. */
  private entries: Entry<C>[] = []

  start(creation: C): void {
    this.entries.push({ creation, known: new Set(this.seen), agreed: false })
  }

  agree(creation: C, answer: unknown): Found<C>[] {
    const entry = this.entries.find(e => e.creation === creation)
    if (!entry) return []
    entry.agreed = true
    if ((answer as { duplicate?: boolean } | null)?.duplicate) return this.find()
    entry.known = new Set(this.seen)
    return []
  }

  /** Refused by the server. */
  drop(creation: C): void {
    this.entries = this.entries.filter(e => e.creation !== creation)
  }

  receive(items: readonly Named[]): Found<C>[] {
    this.items = items
    const found = this.find()
    for (const { id } of items) this.seen.add(id)
    return found
  }

  private find(): Found<C>[] {
    const found: Found<C>[] = []
    for (const entry of this.entries.filter(e => e.agreed)) {
      const name = normalizeName(entry.creation.name)
      const candidates = this.items.filter(i => !entry.known.has(i.id) && normalizeName(i.name) === name)
      const waiting = this.entries.filter(e => e.agreed && normalizeName(e.creation.name) === name)
      const [first] = candidates
      if (!first || candidates.length > waiting.length) continue
      found.push({ creation: entry.creation, id: first.id })
      this.drop(entry.creation)
      for (const other of this.entries) other.known.add(first.id)
    }
    return found
  }
}
