import { describe, it, expect } from 'vitest'
import { MoveToSlot } from './MoveToSlot'
import { AssignVolunteer } from './AssignVolunteer'
import { VolunteerMoved } from '../../domain/events'
import { Post } from '../../domain/model/Post'
import { TimeWindow } from '../../domain/model/TimeWindow'
import { windowsOfPosts } from '../../domain/model/overlap'
import { ConflictError } from '../../domain/errors/ConflictError'
import { ValidationError } from '../../domain/errors/ValidationError'
import { SlotFullError } from '../../domain/errors/SlotFullError'

type ScheduleJSON = { id: string, editionId: string, assignments: { id: string, volunteerId: string, slotId: string }[] }
type SlotJSON = { id: string, postId: string, window: { day: string, startTime: string, endTime: string } }

function setup() {
  const bar = Post.create('Bar', 2)
  bar.addSlot(new TimeWindow('samedi', '18:00', '20:00'))
  const accueil = Post.create('Accueil', 2)
  accueil.addSlot(new TimeWindow('samedi', '19:00', '21:00'))
  const cuisine = Post.create('Cuisine', 1)
  cuisine.addSlot(new TimeWindow('samedi', '20:30', '22:00'))
  const posts = [bar.toJSON(), accueil.toJSON(), cuisine.toJSON()]
  const slotOf = (p: Post) => p.slots[0].toJSON() as SlotJSON
  const assign = (schedule: ScheduleJSON | null, volunteerId: string, p: Post): ScheduleJSON =>
    new AssignVolunteer().execute({ volunteer: { id: volunteerId, name: volunteerId }, slot: slotOf(p), schedule, editionId: 'e', posts }).payload as ScheduleJSON
  const target = (p: Post, minVolunteers: number) => ({ toSlot: { id: slotOf(p).id, window: slotOf(p).window }, toPost: { minVolunteers } })
  return { bar, accueil, cuisine, windows: windowsOfPosts(posts), slotOf, assign, target }
}

const tom = { id: 'tom', name: 'Tom' }

describe('MoveToSlot', () => {
  it('moves the volunteer, ignoring the overlap with the slot being left', () => {
    const { bar, accueil, windows, slotOf, assign, target } = setup()
    let schedule = assign(null, 'lea', accueil)
    schedule = assign(schedule, 'tom', bar)
    const event = new MoveToSlot().execute({ volunteer: tom, fromSlotId: slotOf(bar).id, ...target(accueil, 2), schedule, windows, editionId: 'e' })
    expect(event).toBeInstanceOf(VolunteerMoved)
    expect(event.payload.volunteerId).toBe('tom')
    expect(event.payload.fromSlotId).toBe(slotOf(bar).id)
    expect(event.payload.toSlotId).toBe(slotOf(accueil).id)
    const out = event.payload.schedule as ScheduleJSON
    expect(out.assignments.filter(a => a.slotId === slotOf(bar).id)).toEqual([])
    expect(out.assignments.filter(a => a.slotId === slotOf(accueil).id).map(a => a.volunteerId).sort()).toEqual(['lea', 'tom'])
  })

  it('refuses a volunteer who is not on the origin slot', () => {
    const { bar, accueil, windows, slotOf, assign, target } = setup()
    const schedule = assign(null, 'lea', bar)
    expect(() => new MoveToSlot().execute({ volunteer: tom, fromSlotId: slotOf(bar).id, ...target(accueil, 2), schedule, windows, editionId: 'e' }))
      .toThrow(new ValidationError('not assigned'))
  })

  it('refuses when there is no schedule yet', () => {
    const { bar, accueil, windows, slotOf, target } = setup()
    expect(() => new MoveToSlot().execute({ volunteer: tom, fromSlotId: slotOf(bar).id, ...target(accueil, 2), schedule: null, windows, editionId: 'e' }))
      .toThrow(new ValidationError('not assigned'))
  })

  it('refuses a move to the same slot', () => {
    const { bar, windows, slotOf, assign, target } = setup()
    const schedule = assign(null, 'tom', bar)
    expect(() => new MoveToSlot().execute({ volunteer: tom, fromSlotId: slotOf(bar).id, ...target(bar, 2), schedule, windows, editionId: 'e' }))
      .toThrow(ValidationError)
  })

  it('refuses a full target with SlotFullError and leaves the input schedule untouched', () => {
    const { bar, accueil, windows, slotOf, assign, target } = setup()
    let schedule = assign(null, 'lea', accueil)
    schedule = assign(schedule, 'ines', accueil)
    schedule = assign(schedule, 'tom', bar)
    const before = JSON.parse(JSON.stringify(schedule))
    expect(() => new MoveToSlot().execute({ volunteer: tom, fromSlotId: slotOf(bar).id, ...target(accueil, 2), schedule, windows, editionId: 'e' }))
      .toThrow(SlotFullError)
    expect(schedule).toEqual(before)
  })

  it('refuses a target overlapping another slot of the volunteer and leaves the input untouched', () => {
    const { bar, accueil, cuisine, windows, slotOf, assign, target } = setup()
    let schedule = assign(null, 'tom', bar)
    schedule = assign(schedule, 'tom', cuisine)
    const before = JSON.parse(JSON.stringify(schedule))
    // accueil 19-21 overlaps cuisine 20:30-22 (a third slot)
    expect(() => new MoveToSlot().execute({ volunteer: tom, fromSlotId: slotOf(bar).id, ...target(accueil, 2), schedule, windows, editionId: 'e' }))
      .toThrow(ConflictError)
    expect(schedule).toEqual(before)
  })
})
