import { describe, it, expect } from 'vitest'
import { parseThemePreference, THEME_PREFERENCES } from './ThemePreference'

describe('parseThemePreference', () => {
  it('returns valid preferences unchanged', () => {
    expect(parseThemePreference('contrast')).toBe('contrast')
    expect(parseThemePreference('normal')).toBe('normal')
    expect(parseThemePreference('auto')).toBe('auto')
  })

  it('falls back to auto for unknown values', () => {
    expect(parseThemePreference('dark')).toBe('auto')
    expect(parseThemePreference('')).toBe('auto')
  })

  it('falls back to auto for null', () => {
    expect(parseThemePreference(null)).toBe('auto')
  })
})

describe('THEME_PREFERENCES', () => {
  it('lists the valid values in order', () => {
    expect(THEME_PREFERENCES).toEqual(['auto', 'normal', 'contrast'])
  })
})
