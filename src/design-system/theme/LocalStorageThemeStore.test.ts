import { describe, it, expect, beforeEach, afterEach } from 'vitest'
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

  describe('when storage throws', () => {
    const throwingStorage = {
      getItem: () => { throw new Error('denied') },
      setItem: () => { throw new Error('quota') },
    } as unknown as Storage

    it('load returns auto when getItem throws', () => {
      expect(new LocalStorageThemeStore(throwingStorage).load()).toBe('auto')
    })

    it('save is a no-op when setItem throws', () => {
      const store = new LocalStorageThemeStore(throwingStorage)
      expect(() => store.save('contrast')).not.toThrow()
    })
  })

  describe('when no storage is available', () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')

    afterEach(() => {
      if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    })

    beforeEach(() => {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        get() { throw new DOMException('blocked', 'SecurityError') },
      })
    })

    it('load returns auto', () => {
      expect(new LocalStorageThemeStore().load()).toBe('auto')
    })

    it('save is a no-op', () => {
      expect(() => new LocalStorageThemeStore().save('normal')).not.toThrow()
    })
  })
})
