import { describe, it, expect } from 'vitest'
import { TakeSlot } from './TakeSlot'
import { AssignVolunteer } from './AssignVolunteer'
import { VolunteerAssigned } from '../../domain/events'
import { Post } from '../../domain/model/Post'
import { TimeWindow } from '../../domain/model/TimeWindow'
import { windowsOfPosts } from '../../domain/model/overlap'
import { ConflictError } from '../../domain/errors/ConflictError'
import { ValidationError } from '../../domain/errors/ValidationError'
import { SlotFullError } from '../../domain/errors/SlotFullError'

type ScheduleJSON = { id: string, editionId: string, assignments: { id: string, volunteerId: string, slotId: string }[] }

function setup() {
  const bar = Post.create('Bar', 2)
  bar.addSlot(new TimeWindow('samedi', '19:00', '21:00'))
  const accueil = Post.create('Accueil', 2)
  accueil.addSlot(new TimeWindow('samedi', '18:00', '22:00'))
  const posts = [bar.toJSON(), accueil.toJSON()]
  const slotOf = (p: Post) => { const s = p.slots[0].toJSON() as { id: string, window: { day: string, startTime: string, endTime: string } }; return { id: s.id, window: s.window } }
  const assign = (schedule: ScheduleJSON | null, volunteerId: string, p: Post): ScheduleJSON => {
    const s = p.slots[0].toJSON() as { id: string, postId: string, window: { day: string, startTime: string, endTime: string } }
    return new AssignVolunteer().execute({ volunteer: { id: volunteerId, name: volunteerId }, slot: s, schedule, editionId: 'e', posts }).payload as ScheduleJSON
  }
  return { bar, accueil, posts, windows: windowsOfPosts(posts), barSlot: slotOf(bar), assign }
}

describe('TakeSlot', () => {
  it('assigns the volunteer to a slot under its minimum', () => {
    const { bar, barSlot, windows, assign } = setup()
    const schedule = assign(null, 'lea', bar)
    const event = new TakeSlot().execute({ volunteer: { id: 'tom', name: 'Tom' }, slot: barSlot, post: { minVolunteers: 2 }, schedule, windows, editionId: 'e' })
    expect(event).toBeInstanceOf(VolunteerAssigned)
    const out = event.payload as ScheduleJSON
    expect(out.assignments.map(a => a.volunteerId).sort()).toEqual(['lea', 'tom'])
  })

  it('works on an empty schedule', () => {
    const { barSlot, windows } = setup()
    const event = new TakeSlot().execute({ volunteer: { id: 'tom', name: 'Tom' }, slot: barSlot, post: { minVolunteers: 2 }, schedule: null, windows, editionId: 'e' })
    expect((event.payload as ScheduleJSON).assignments).toHaveLength(1)
  })

  it('refuses a full slot with SlotFullError', () => {
    const { bar, barSlot, windows, assign } = setup()
    let schedule = assign(null, 'lea', bar)
    schedule = assign(schedule, 'ines', bar)
    expect(() => new TakeSlot().execute({ volunteer: { id: 'tom', name: 'Tom' }, slot: barSlot, post: { minVolunteers: 2 }, schedule, windows, editionId: 'e' }))
      .toThrow(SlotFullError)
  })

  it('refuses an overlap with ConflictError', () => {
    const { accueil, barSlot, windows, assign } = setup()
    const schedule = assign(null, 'tom', accueil)
    expect(() => new TakeSlot().execute({ volunteer: { id: 'tom', name: 'Tom' }, slot: barSlot, post: { minVolunteers: 2 }, schedule, windows, editionId: 'e' }))
      .toThrow(ConflictError)
  })

  it('refuses a slot already taken by the volunteer with ValidationError', () => {
    const { bar, barSlot, windows, assign } = setup()
    const schedule = assign(null, 'tom', bar)
    expect(() => new TakeSlot().execute({ volunteer: { id: 'tom', name: 'Tom' }, slot: barSlot, post: { minVolunteers: 2 }, schedule, windows, editionId: 'e' }))
      .toThrow(new ValidationError('already assigned'))
  })
})
