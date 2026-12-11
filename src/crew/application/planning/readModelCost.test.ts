import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CrewView } from './CrewView'
import type { PlanningFilters } from './filters'

const overlap = vi.hoisted(() => ({ calls: 0 }))
vi.mock('../../domain/model/overlap', async importOriginal => {
  const actual = await importOriginal<typeof import('../../domain/model/overlap')>()
  return { ...actual, conflictsOf: (...args: Parameters<typeof actual.conflictsOf>) => { overlap.calls++; return actual.conflictsOf(...args) } }
})

const { postsView } = await import('./postsView')
const { volunteersView } = await import('./volunteersView')
const { deroule } = await import('./deroule')
const { todoCount, slotStatus } = await import('./filters')
const { postFill } = await import('./stats')
const { fixtureA } = await import('./fixtureA')

const none: PlanningFilters = { days: new Set(), todoOnly: false, search: '' }

/** 35 posts × 9 slots = 315 slots, 2 assignments per slot = 630 assignments, 60 volunteers. */
function bigView(): CrewView {
  const days = ['vendredi', 'samedi', 'dimanche']
  const volunteers = Array.from({ length: 60 }, (_, i) => ({ id: `v${i}`, name: `Bénévole ${i}` }))
  const posts = Array.from({ length: 35 }, (_, p) => ({
    id: `p${p}`, name: `Poste ${p}`, minVolunteers: 3, location: '',
    slots: Array.from({ length: 9 }, (_, s) => ({
      id: `p${p}-s${s}`, postId: `p${p}`,
      window: { day: days[s % 3]!, startTime: `${String(8 + Math.floor(s / 3) * 4).padStart(2, '0')}:00`, endTime: `${String(10 + Math.floor(s / 3) * 4).padStart(2, '0')}:00` },
    })),
  }))
  const assignments = posts.flatMap((post, p) => post.slots.flatMap((slot, s) => [0, 1].map(k => ({
    id: `a-${slot.id}-${k}`, volunteerId: `v${(p * 9 + s * 2 + k) % 60}`, slotId: slot.id,
  }))))
  return { ...fixtureA, volunteers, posts, schedule: { id: 's', editionId: 'e', assignments }, presences: {}, editionDays: [] }
}

beforeEach(() => { overlap.calls = 0 })

describe('read model cost', () => {
  it('computes the conflicts once per view, whatever the number of slots and read-model calls', () => {
    const view = bigView()
    postsView(view, none)
    postsView(view, { ...none, todoOnly: true })
    todoCount(view, none)
    deroule(view, none)
    volunteersView(view, none)
    postFill(view)
    slotStatus(view, 'p0-s0')
    expect(overlap.calls).toBe(1)
  })

  it('recomputes for a new view (views are immutable snapshots)', () => {
    postsView(bigView(), none)
    postsView(bigView(), none)
    expect(overlap.calls).toBe(2)
  })

  it('one full pass over 315 slots / 630 assignments stays well under the old ~1.2 s', () => {
    const view = bigView()
    const start = performance.now()
    postsView(view, none)
    todoCount(view, none)
    todoCount(view, none)
    deroule(view, none)
    volunteersView(view, none)
    expect(performance.now() - start).toBeLessThan(250)
  })
})
