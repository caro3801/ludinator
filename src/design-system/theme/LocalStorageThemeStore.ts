import { parseThemePreference, type ThemePreference } from './ThemePreference'
import type { ThemeStore } from './ThemeStore'

const STORAGE_KEY = 'ludinator:theme'

export class LocalStorageThemeStore implements ThemeStore {
  constructor(private readonly storage: Storage = localStorage) {}

  load(): ThemePreference {
    return parseThemePreference(this.storage.getItem(STORAGE_KEY))
  }

  save(preference: ThemePreference): void {
    this.storage.setItem(STORAGE_KEY, preference)
  }
}
