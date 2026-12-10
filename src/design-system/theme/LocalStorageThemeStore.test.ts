import { describe, it, expect, beforeEach } from 'vitest'
import { LocalStorageThemeStore } from './LocalStorageThemeStore'

describe('LocalStorageThemeStore', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('loads auto when nothing is stored', () => {
    expect(new LocalStorageThemeStore().load()).toBe('auto')
  })

  it('loads auto when the stored value is garbage', () => {
    localStorage.setItem('ludinator:theme', 'garbage')
    expect(new LocalStorageThemeStore().load()).toBe('auto')
  })

  it('loads a stored valid preference', () => {
    localStorage.setItem('ludinator:theme', 'normal')
    expect(new LocalStorageThemeStore().load()).toBe('normal')
  })

  it('saves the preference under ludinator:theme', () => {
    new LocalStorageThemeStore().save('contrast')
    expect(localStorage.getItem('ludinator:theme')).toBe('contrast')
  })

  it('uses an injected Storage instead of localStorage', () => {
    const data = new Map<string, string>()
    const fake = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => { data.set(k, v) },
    } as unknown as Storage
    const store = new LocalStorageThemeStore(fake)
    store.save('normal')
    expect(data.get('ludinator:theme')).toBe('normal')
    expect(store.load()).toBe('normal')
    expect(localStorage.getItem('ludinator:theme')).toBeNull()
  })
})
