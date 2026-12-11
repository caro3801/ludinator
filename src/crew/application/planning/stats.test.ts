import { describe, expect, it } from 'vitest'
import { fixtureA } from './fixtureA'
import { postFill, volunteerHours } from './stats'

describe('volunteerHours', () => {
  it('sorts by hours descending then by name; everyone is listed, even with 0 h', () => {
    const rows = volunteerHours(fixtureA)
    expect(rows[0]).toEqual({ id: 'karim', name: 'Karim', hours: 6.5 })
    expect(rows.map((r) => [r.name, r.hours])).toEqual([
      ['Karim', 6.5], ['Inès', 4], ['Max', 4], ['Léa', 2], ['Tom', 2], ['Paul', 0],
    ])
  })
})

describe('postFill', () => {
  it('counts complete slots over all slots, in post order', () => {
    expect(postFill(fixtureA)).toEqual([
      { postId: 'bar', name: 'Bar', complete: 0, total: 3 },
      { postId: 'montage', name: 'Montage', complete: 0, total: 2 },
      { postId: 'accueil', name: 'Accueil', complete: 1, total: 1 },
      { postId: 'cuisine', name: 'Cuisine', complete: 2, total: 2 },
      { postId: 'parking', name: 'Parking', complete: 0, total: 0 },
    ])
  })
})
