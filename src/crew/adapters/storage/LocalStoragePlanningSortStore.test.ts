import { describe, expect, it } from 'vitest'
import { DEFAULT_SORT } from '../../application/planning/sorting'
import { LocalStoragePlanningSortStore } from './LocalStoragePlanningSortStore'

const KEY = 'ludinator:crew:sort'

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

describe('LocalStoragePlanningSortStore', () => {
  it('sorts by name when nothing is saved', () => {
    expect(new LocalStoragePlanningSortStore(memoryStorage()).load()).toEqual(DEFAULT_SORT)
  })

  it('reads back what it saved, as JSON under the per-device key ludinator:crew:sort', () => {
    const storage = memoryStorage()
    new LocalStoragePlanningSortStore(storage).save({ posts: 'todo', volunteers: 'conflicts' })
    expect(JSON.parse(storage.getItem(KEY)!)).toEqual({ posts: 'todo', volunteers: 'conflicts' })
    expect(new LocalStoragePlanningSortStore(storage).load()).toEqual({ posts: 'todo', volunteers: 'conflicts' })
  })

  it('treats broken JSON and unknown values as the default', () => {
    for (const raw of ['{', '', 'null', '"todo"', '{"posts":"zzz"}'])
      expect(new LocalStoragePlanningSortStore(memoryStorage({ [KEY]: raw })).load()).toEqual(DEFAULT_SORT)
  })

  it('swallows storage errors', () => {
    const store = new LocalStoragePlanningSortStore(throwing())
    expect(store.load()).toEqual(DEFAULT_SORT)
    expect(() => store.save({ posts: 'todo', volunteers: 'name' })).not.toThrow()
  })
})
