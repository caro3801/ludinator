import { describe, it, expect } from 'vitest'
import { UpdateSlotInPost } from './UpdateSlotInPost'
import { SlotUpdatedInPost } from '../../domain/events'
import { Volunteer } from '../../domain/model/Volunteer'
import { Post } from '../../domain/model/Post'
import { TimeWindow } from '../../domain/model/TimeWindow'
import { Schedule } from '../../domain/model/Schedule'
import { ValidationError } from '../../domain/errors/ValidationError'
import { ConflictError } from '../../domain/errors/ConflictError'

// 2026-07-04 is a samedi, 2026-07-05 a dimanche.
const DAYS = ['2026-07-04', '2026-07-05']

describe('UpdateSlotInPost', () => {
  it('emits SlotUpdatedInPost with updated window', () => {
    const p = Post.create('Accueil', 2)
    p.addSlot(new TimeWindow('samedi', '09:00', '12:00'))
    const slotId = p.slots[0].id
    const event = new UpdateSlotInPost().execute({ post: p.toJSON(), slotId, day: 'dimanche', startTime: '10:00', endTime: '14:00', schedule: null, posts: [p.toJSON()], editionDays: DAYS })
    expect(event).toBeInstanceOf(SlotUpdatedInPost)
    expect(event.payload.slots[0].window.day).toBe('dimanche')
    expect(event.payload.slots[0].window.startTime).toBe('10:00')
  })

  it('throws when slotId not found', () => {
    const post = Post.create('Accueil', 2).toJSON()
    expect(() => new UpdateSlotInPost().execute({ post, slotId: 'unknown', day: 'samedi', startTime: '09:00', endTime: '12:00', schedule: null, posts: [post], editionDays: DAYS })).toThrow()
  })

  describe('non-overlap', () => {
    const setup = () => {
      const alice = Volunteer.create('Alice')
      const bar = Post.create('Bar', 1)
      bar.addSlot(new TimeWindow('samedi', '10:00', '12:00'))
      const accueil = Post.create('Accueil', 1)
      accueil.addSlot(new TimeWindow('samedi', '18:00', '20:00'))
      const windows = new Map(
        [...bar.slots, ...accueil.slots].map(s => [s.id, s.window] as const),
      )
      const schedule = Schedule.create('edition-2024')
      schedule.assign(alice, bar.slots[0], windows)
      schedule.assign(alice, accueil.slots[0], windows)
      return { alice, bar, accueil, schedule }
    }

    it('throws a ConflictError naming the volunteer when the new window overlaps one of their other slots', () => {
      const { alice, bar, accueil, schedule } = setup()
      let error: unknown
      try {
        new UpdateSlotInPost().execute({
          post: bar.toJSON(), slotId: bar.slots[0].id, day: 'samedi', startTime: '19:00', endTime: '21:00',
          schedule: schedule.toJSON() as never, posts: [bar.toJSON(), accueil.toJSON()], editionDays: DAYS,
        })
      } catch (e) { error = e }
      expect(error).toBeInstanceOf(ConflictError)
      expect((error as Error).message).toContain(alice.id)
    })

    it('accepts a move that does not overlap, and ignores the slot being edited', () => {
      const { bar, accueil, schedule } = setup()
      const event = new UpdateSlotInPost().execute({
        post: bar.toJSON(), slotId: bar.slots[0].id, day: 'samedi', startTime: '11:00', endTime: '13:00',
        schedule: schedule.toJSON() as never, posts: [bar.toJSON(), accueil.toJSON()], editionDays: DAYS,
      })
      expect(event.payload.slots[0].window.startTime).toBe('11:00')
    })
  })

  describe('festival days only', () => {
    const setup = () => {
      const p = Post.create('Accueil', 2)
      p.addSlot(new TimeWindow('samedi', '09:00', '12:00'))
      return p
    }

    it('refuses moving a slot to a day outside the festival', () => {
      const p = setup()
      expect(() => new UpdateSlotInPost().execute({ post: p.toJSON(), slotId: p.slots[0].id, day: 'lundi', startTime: '09:00', endTime: '12:00', schedule: null, posts: [p.toJSON()], editionDays: DAYS }))
        .toThrow(new ValidationError('Ce jour ne fait pas partie du festival.'))
    })

    it('asks for the festival days first when none is configured', () => {
      const p = setup()
      expect(() => new UpdateSlotInPost().execute({ post: p.toJSON(), slotId: p.slots[0].id, day: 'samedi', startTime: '09:00', endTime: '12:00', schedule: null, posts: [p.toJSON()], editionDays: [] }))
        .toThrow(new ValidationError("Indique d'abord les jours du festival."))
    })
  })
})
