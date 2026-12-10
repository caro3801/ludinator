import { describe, it, expect } from 'vitest'
import { NAV_ITEMS, activeModule } from './navigation'

describe('NAV_ITEMS', () => {
  it('lists Crew then Fest', () => {
    expect(NAV_ITEMS).toEqual([
      { id: 'crew', label: 'Crew', href: '/', icon: 'users' },
      { id: 'fest', label: 'Fest', href: '/fest.html', icon: 'ticket' },
    ])
  })
})

describe('activeModule', () => {
  it.each([
    ['/', 'crew'],
    ['/index.html', 'crew'],
    ['/update.html', 'crew'],
    ['/fest.html', 'fest'],
    ['/admin.html', null],
    ['/inconnu', null],
    ['/fest.html/', null],
  ])('%s -> %s', (path, expected) => {
    expect(activeModule(path)).toBe(expected)
  })
})
