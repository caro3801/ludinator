import { parseFestSection, type FestSection } from '../../domain/festSection'
import type { FestViewStore } from '../../ports/FestViewStore'

/** Per device, not per account: the last pane is a habit of the phone or tablet in hand. */
const STORAGE_KEY = 'ludinator:fest:view'

export class LocalStorageFestViewStore implements FestViewStore {
  constructor(private readonly injected?: Storage) {}

  load(): FestSection {
    const storage = this.resolveStorage()
    if (!storage) return 'programme'
    try {
      return parseFestSection(storage.getItem(STORAGE_KEY))
    } catch {
      return 'programme'
    }
  }

  save(section: FestSection): void {
    const storage = this.resolveStorage()
    if (!storage) return
    try {
      storage.setItem(STORAGE_KEY, section)
    } catch {
      // Storage refused the write (quota, privacy mode): the choice just is not remembered.
    }
  }

  private resolveStorage(): Storage | null {
    if (this.injected) return this.injected
    try {
      return globalThis.localStorage ?? null
    } catch {
      return null
    }
  }
}
