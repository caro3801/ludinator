import { describe, it, expect } from 'vitest'
import { fixtureMySlots } from './fixtureMySlots'
import { openSlots, changeCandidates } from './openSlots'
import type { CrewView } from '../planning/CrewView'

function withExtra(): CrewView {
  const view: CrewView = structuredClone(fixtureMySlots)
  view.posts.push({
    id: 'cuisine', name: 'Cuisine', minVolunteers: 3, location: 'Hall',
    slots: [
      { id: 'cui-sam-17', postId: 'cuisine', window: { day: 'samedi', startTime: '17:00', endTime: '19:00' } }, // overlaps Bar sam
      { id: 'cui-sam-20', postId: 'cuisine', window: { day: 'samedi', startTime: '20:00', endTime: '22:00' } }, // 1/3 after a2
      { id: 'cui-dim-09', postId: 'cuisine', window: { day: 'dimanche', startTime: '09:00', endTime: '11:00' } }, // 0/3
      { id: 'cui-full', postId: 'cuisine', window: { day: 'dimanche', startTime: '16:00', endTime: '18:00' } }, // full
    ],
  })
  view.schedule!.assignments.push(
    { id: 'x1', volunteerId: 'tom', slotId: 'cui-sam-20' },
    ...['tom', 'ines', 'lea2'].map((v, i) => ({ id: `f${i}`, volunteerId: v, slotId: 'cui-full' })),
  )
  return view
}

describe('openSlots', () => {
  it('lists under-minimum slots without overlap, sorted by day then time, with missing count', () => {
    const open = openSlots(withExtra(), 'lea')
    expect(open.map((o) => o.slotId)).toEqual(['cui-sam-20', 'cui-dim-09'])
    expect(open[0]).toEqual({ slotId: 'cui-sam-20', postName: 'Cuisine', location: 'Hall', day: 'samedi', startTime: '20:00', endTime: '22:00', missing: 2 })
    expect(open[1].missing).toBe(3)
  })
  it('excludes slots the volunteer is already on, even under the minimum (bar-dim 1/3)', () => {
    expect(openSlots(withExtra(), 'lea').some((o) => o.slotId === 'bar-dim')).toBe(false)
  })
  it('presence does not filter', () => {
    const view = withExtra()
    view.presences = { lea: { dimanche: { kind: 'absent' } } }
    expect(openSlots(view, 'lea').map((o) => o.slotId)).toContain('cui-dim-09')
  })
})

describe('changeCandidates', () => {
  it('ignores the origin slot for overlap, same day first, and requires presence cover', () => {
    const view = withExtra()
    // moving away from bar-sam frees 17:00-19:00 for Léa
    const ids = changeCandidates(view, 'lea', 'bar-sam').map((o) => o.slotId)
    expect(ids).toEqual(['cui-sam-17', 'cui-sam-20', 'cui-dim-09'])
    view.presences = { lea: { dimanche: { kind: 'range', from: '12:00', to: '18:00' } } }
    expect(changeCandidates(view, 'lea', 'bar-sam').map((o) => o.slotId)).toEqual(['cui-sam-17', 'cui-sam-20'])
  })
  it('same day as the origin comes first even when later in the order', () => {
    const view = withExtra()
    const ids = changeCandidates(view, 'lea', 'bar-dim').map((o) => o.slotId)
    expect(ids[0]).toBe('cui-dim-09')
  })
})
