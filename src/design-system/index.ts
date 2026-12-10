import './index.css'
import './components/DsIcon'
import './components/DsStatus'
import './components/DsStepper'
import './components/DsSegmented'
import './components/DsDrawer'
import './components/DsToaster'
import { applyTheme } from './theme/applyTheme'
import { LocalStorageThemeStore } from './theme/LocalStorageThemeStore'
import type { ThemeStore } from './theme/ThemeStore'

export function initTheme(store: ThemeStore = new LocalStorageThemeStore()): void {
  applyTheme(document.documentElement, store.load())
}
