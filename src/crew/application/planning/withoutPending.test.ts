import { describe, expect, it } from 'vitest'
import { fixtureA } from './fixtureA'
import { withoutPending } from './withoutPending'

describe('withoutPending', () => {
  it('returns the same view when nothing is pending', () => {
    expect(withoutPending(fixtureA, {})).toBe(fixtureA)
    expect(withoutPending(fixtureA, { posts: new Set(), slots: new Set() })).toBe(fixtureA)
  })

  it('hides a pending post with its slots and their assignments', () => {
    const view = withoutPending(fixtureA, { posts: new Set(['bar']) })
    expect(view.posts.map(p => p.id)).not.toContain('bar')
    expect(view.schedule!.assignments.some(a => a.slotId.startsWith('bar-'))).toBe(false)
    expect(view.posts.length).toBe(fixtureA.posts.length - 1)
    expect(fixtureA.posts.map(p => p.id)).toContain('bar') // input untouched
  })

  it('hides a pending slot and its assignments, keeping the post', () => {
    const view = withoutPending(fixtureA, { slots: new Set(['bar-sam-18']) })
    const bar = view.posts.find(p => p.id === 'bar')!
    expect(bar.slots.map(s => s.id)).toEqual(['bar-sam-16', 'bar-dim-14'])
    expect(view.schedule!.assignments.some(a => a.slotId === 'bar-sam-18')).toBe(false)
  })

  it('hides a pending volunteer and their assignments', () => {
    const view = withoutPending(fixtureA, { volunteers: new Set(['lea']) })
    expect(view.volunteers.map(v => v.id)).not.toContain('lea')
    expect(view.schedule!.assignments.some(a => a.volunteerId === 'lea')).toBe(false)
  })

  it('copes with a view without schedule', () => {
    const view = withoutPending({ ...fixtureA, schedule: null }, { posts: new Set(['bar']) })
    expect(view.schedule).toBeNull()
  })
})
