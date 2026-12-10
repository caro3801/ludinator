export type ThemePreference = 'auto' | 'normal' | 'contrast'

export const THEME_PREFERENCES: readonly ThemePreference[] = ['auto', 'normal', 'contrast']

export function parseThemePreference(raw: string | null): ThemePreference {
  return (THEME_PREFERENCES as readonly string[]).includes(raw ?? '')
    ? (raw as ThemePreference)
    : 'auto'
}
