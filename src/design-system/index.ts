import './index.css'
import './components/DsIcon'
import { applyTheme } from './theme/applyTheme'
import { LocalStorageThemeStore } from './theme/LocalStorageThemeStore'
import type { ThemeStore } from './theme/ThemeStore'

export function initTheme(store: ThemeStore = new LocalStorageThemeStore()): void {
  applyTheme(document.documentElement, store.load())
}
