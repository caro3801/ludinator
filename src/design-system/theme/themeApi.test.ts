import { describe, it, expect, beforeEach } from 'vitest'
import { getThemePreference, setThemePreference, THEME_LABELS, THEME_PREFERENCES } from '../index'
import type { ThemePreference } from '../index'
import type { ThemeStore } from './ThemeStore'

class MemoryThemeStore implements ThemeStore {
  constructor(private value: ThemePreference = 'auto') {}
  load(): ThemePreference { return this.value }
  save(preference: ThemePreference): void { this.value = preference }
}

describe('theme API', () => {
  beforeEach(() => {
    delete document.documentElement.dataset.theme
  })

  it('saves then applies the preference', () => {
    const store = new MemoryThemeStore()
    setThemePreference('contrast', store)
    expect(store.load()).toBe('contrast')
    expect(document.documentElement.dataset.theme).toBe('contrast')
  })

  it('removes data-theme for auto', () => {
    const store = new MemoryThemeStore()
    setThemePreference('contrast', store)
    setThemePreference('auto', store)
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
  })

  it('reads the stored preference', () => {
    expect(getThemePreference(new MemoryThemeStore('normal'))).toBe('normal')
  })

  it('labels every preference in French', () => {
    expect(THEME_LABELS).toEqual({ auto: 'Auto', normal: 'Normal', contrast: 'Fort contraste' })
    expect(THEME_PREFERENCES).toEqual(['auto', 'normal', 'contrast'])
  })
})
