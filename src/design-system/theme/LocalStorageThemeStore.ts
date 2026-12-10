import { parseThemePreference, type ThemePreference } from './ThemePreference'
import type { ThemeStore } from './ThemeStore'

const STORAGE_KEY = 'ludinator:theme'

export class LocalStorageThemeStore implements ThemeStore {
  constructor(private readonly injected?: Storage) {}

  load(): ThemePreference {
    const storage = this.resolveStorage()
    if (!storage) return 'auto'
    try {
      return parseThemePreference(storage.getItem(STORAGE_KEY))
    } catch {
      return 'auto'
    }
  }

  save(preference: ThemePreference): void {
    const storage = this.resolveStorage()
    if (!storage) return
    try {
      storage.setItem(STORAGE_KEY, preference)
    } catch {
      // Storage refused the write (quota, privacy mode): keep the in-memory default.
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
