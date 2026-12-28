import './index.css'
import './components/DsIcon'
import './components/DsStatus'
import './components/DsStepper'
import './components/DsSegmented'
import './components/DsMenu'
import './components/DsDrawer'
import './components/DsToaster'
import './components/DsBarChart'
import { applyTheme } from './theme/applyTheme'
import { LocalStorageThemeStore } from './theme/LocalStorageThemeStore'
import type { ThemePreference } from './theme/ThemePreference'
import type { ThemeStore } from './theme/ThemeStore'

export function initTheme(store: ThemeStore = new LocalStorageThemeStore()): void {
  applyTheme(document.documentElement, store.load())
}

export { THEME_PREFERENCES } from './theme/ThemePreference'
export type { ThemePreference } from './theme/ThemePreference'

export const THEME_LABELS: Readonly<Record<ThemePreference, string>> = {
  auto: 'Auto',
  normal: 'Normal',
  contrast: 'Fort contraste',
}

export function getThemePreference(store: ThemeStore = new LocalStorageThemeStore()): ThemePreference {
  return store.load()
}

export function setThemePreference(
  preference: ThemePreference,
  store: ThemeStore = new LocalStorageThemeStore(),
): void {
  store.save(preference)
  applyTheme(document.documentElement, preference)
}
