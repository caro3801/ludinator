import type { ThemePreference } from './ThemePreference'

export interface ThemeStore {
  load(): ThemePreference
  save(preference: ThemePreference): void
}
