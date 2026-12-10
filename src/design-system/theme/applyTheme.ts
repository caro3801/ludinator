import type { ThemePreference } from './ThemePreference'

export function applyTheme(root: HTMLElement, preference: ThemePreference): void {
  if (preference === 'auto') {
    delete root.dataset.theme
  } else {
    root.dataset.theme = preference
  }
}
