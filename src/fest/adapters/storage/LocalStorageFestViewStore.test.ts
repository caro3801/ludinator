import { describe, expect, it } from 'vitest'
import { LocalStorageFestViewStore } from './LocalStorageFestViewStore'

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial))
  return {
    getItem: k => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, v) },
    removeItem: k => { data.delete(k) },
    clear: () => data.clear(),
    key: i => [...data.keys()][i] ?? null,
    get length() { return data.size },
  }
}

const throwing = (): Storage => ({
  getItem: () => { throw new Error('denied') },
  setItem: () => { throw new Error('denied') },
  removeItem: () => {}, clear: () => {}, key: () => null, length: 0,
})

describe('LocalStorageFestViewStore', () => {
  it('opens on « programme » when nothing is saved', () => {
    expect(new LocalStorageFestViewStore(memoryStorage()).load()).toBe('programme')
  })

  it('returns the saved section, under the per-device key ludinator:fest:view', () => {
    const storage = memoryStorage()
    new LocalStorageFestViewStore(storage).save('entries')
    expect(storage.getItem('ludinator:fest:view')).toBe('entries')
    expect(new LocalStorageFestViewStore(storage).load()).toBe('entries')
  })

  it('treats an unknown saved value as « programme »', () => {
    expect(new LocalStorageFestViewStore(memoryStorage({ 'ludinator:fest:view': 'nope' })).load()).toBe('programme')
  })

  it('swallows storage errors', () => {
    const store = new LocalStorageFestViewStore(throwing())
    expect(store.load()).toBe('programme')
    expect(() => store.save('attendance')).not.toThrow()
  })
})
