import { describe, expect, it } from 'vitest'
import type { CrewView } from './CrewView'
import type { PlanningFilters } from './filters'
import { fixtureA } from './fixtureA'
import { postsView } from './postsView'
import { DEFAULT_SORT, parsePlanningSort, type VolunteerSort } from './sorting'
import { volunteersView } from './volunteersView'

const NO_FILTERS: PlanningFilters = { days: new Set(), todoOnly: false, search: '' }
const names = (sort: VolunteerSort, view: CrewView = fixtureA) => volunteersView(view, NO_FILTERS, sort).map(v => v.name)
const assign = (...pairs: Array<[volunteerId: string, slotId: string]>): CrewView['schedule'] => ({
  ...fixtureA.schedule!,
  assignments: [...fixtureA.schedule!.assignments, ...pairs.map(([volunteerId, slotId], i) => ({ id: `x${i}`, volunteerId, slotId }))],
})

describe('volunteersView › sort', () => {
  it('sorts by hours, both ways, then by name', () => {
    expect(names('hours-asc')).toEqual(['Paul', 'Léa', 'Tom', 'Inès', 'Max', 'Karim'])
    expect(names('hours-desc')).toEqual(['Karim', 'Inès', 'Max', 'Léa', 'Tom', 'Paul'])
  })

  it('puts the people in conflict first, by name in each group', () => {
    const view = { ...fixtureA, schedule: assign(['max', 'bar-sam-18'], ['lea', 'accueil-sam']) }
    expect(names('conflicts', view)).toEqual(['Léa', 'Max', 'Inès', 'Karim', 'Paul', 'Tom'])
    expect(names('conflicts')).toEqual(names('name'))
  })

  it('treats hours shown as equal as equal, whatever the rounding of their sum', () => {
    // 6 min + 12 min against 18 min: 0.1 + 0.2 is not 0.3 in floating point.
    const slot = (id: string, startTime: string, endTime: string) => ({ id, postId: 'p', window: { day: 'samedi', startTime, endTime } })
    const view: CrewView = {
      ...fixtureA,
      volunteers: [{ id: 'z', name: 'Zoé' }, { id: 'a', name: 'Ana' }],
      posts: [{ id: 'p', name: 'P', minVolunteers: 1, location: '', slots: [slot('s6', '10:00', '10:06'), slot('s12', '11:00', '11:12'), slot('s18', '12:00', '12:18')] }],
      schedule: { ...fixtureA.schedule!, assignments: [
        { id: '1', volunteerId: 'a', slotId: 's6' }, { id: '2', volunteerId: 'a', slotId: 's12' }, { id: '3', volunteerId: 'z', slotId: 's18' },
      ] },
    }
    expect(names('hours-asc', view)).toEqual(['Ana', 'Zoé'])
  })
})

describe('postsView › sort', () => {
  const posts = (view: CrewView, filters: Partial<PlanningFilters> = {}) =>
    postsView(view, { ...NO_FILTERS, ...filters }, 'todo').map(r => r.post.name)

  it('puts the posts with the most slots to fill first, a post without slot last', () => {
    expect(posts(fixtureA)).toEqual(['Bar', 'Montage', 'Accueil', 'Cuisine', 'Parking'])
  })

  it('keeps a post without slot last, even before the complete ones by name', () => {
    const view = { ...fixtureA, posts: fixtureA.posts.map(p => p.id === 'parking' ? { ...p, name: 'Aaa' } : p) }
    expect(posts(view)).toEqual(['Bar', 'Montage', 'Accueil', 'Cuisine', 'Aaa'])
  })

  it('at equal slots to fill, puts the most people missing first', () => {
    const view = { ...fixtureA, posts: fixtureA.posts.map(p => p.id === 'accueil' ? { ...p, minVolunteers: 2 } : p.id === 'cuisine' ? { ...p, minVolunteers: 4, slots: p.slots.slice(0, 1) } : p) }
    // One slot to fill each: Cuisine misses 3 people, Accueil 1.
    expect(posts(view)).toEqual(['Bar', 'Montage', 'Cuisine', 'Accueil', 'Parking'])
  })

  it('follows the filtered days, like the summary of each post', () => {
    expect(posts(fixtureA, { days: new Set(['vendredi']) })[0]).toBe('Montage')
  })
})

describe('parsePlanningSort', () => {
  it('keeps the valid fields and falls back to the name for anything else', () => {
    for (const raw of [undefined, null, 'x', 3, [], {}, { posts: 'zzz' }, { posts: 'conflicts', volunteers: 'todo' }, { posts: ['todo'] }])
      expect(parsePlanningSort(raw)).toEqual({ posts: 'name', volunteers: 'name' })
    expect(parsePlanningSort({ volunteers: 'hours-asc' })).toEqual({ posts: 'name', volunteers: 'hours-asc' })
    expect(parsePlanningSort({ posts: 'todo', volunteers: 'zzz', other: 1 })).toEqual({ posts: 'todo', volunteers: 'name' })
    expect(DEFAULT_SORT).toEqual({ posts: 'name', volunteers: 'name' })
  })
})
