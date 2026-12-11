import { describe, it, expect } from 'vitest'
import { AddSlotToPost } from './AddSlotToPost'
import { SlotAddedToPost } from '../../domain/events'
import { Post } from '../../domain/model/Post'
import { ValidationError } from '../../domain/errors/ValidationError'

// 2026-07-04 is a samedi, 2026-07-05 a dimanche.
const DAYS = ['2026-07-04', '2026-07-05']

describe('AddSlotToPost', () => {
  it('emits SlotAddedToPost with updated slots', () => {
    const post = Post.create('Accueil', 2).toJSON()
    const event = new AddSlotToPost().execute({ post, day: 'samedi', startTime: '09:00', endTime: '12:00', editionDays: DAYS })
    expect(event).toBeInstanceOf(SlotAddedToPost)
    expect(event.payload.slots).toHaveLength(1)
    expect(event.payload.slots[0].window.day).toBe('samedi')
  })

  it('throws when startTime >= endTime', () => {
    const post = Post.create('Accueil', 2).toJSON()
    expect(() => new AddSlotToPost().execute({ post, day: 'samedi', startTime: '12:00', endTime: '09:00', editionDays: DAYS })).toThrow()
  })

  it.each([
    { day: '', startTime: '09:00', endTime: '12:00' },
    { day: 'samedi', startTime: '', endTime: '12:00' },
    { day: 'samedi', startTime: '09:00', endTime: '' },
    { day: 'samedi', startTime: '9h', endTime: '12:00' },
  ])('rejects malformed input %j', input => {
    const post = Post.create('Accueil', 2).toJSON()
    expect(() => new AddSlotToPost().execute({ post, editionDays: DAYS, ...input })).toThrow(ValidationError)
  })

  it('trims the day', () => {
    const post = Post.create('Accueil', 2).toJSON()
    const event = new AddSlotToPost().execute({ post, day: 'samedi ', startTime: '09:00', endTime: '12:00', editionDays: DAYS })
    expect(event.payload.slots[0].window.day).toBe('samedi')
  })

  it('still works when the post holds an old malformed slot (lenient replay)', () => {
    const post = { ...Post.create('Accueil', 2).toJSON(), slots: [{ id: 's-old', postId: 'p', window: { day: '', startTime: '', endTime: '' } }] }
    const event = new AddSlotToPost().execute({ post, day: 'samedi', startTime: '09:00', endTime: '12:00', editionDays: DAYS })
    expect(event.payload.slots).toHaveLength(2)
  })

  describe('festival days only', () => {
    const post = () => Post.create('Accueil', 2).toJSON()

    it('accepts a day of the festival, case and spaces ignored', () => {
      const event = new AddSlotToPost().execute({ post: post(), day: ' Dimanche ', startTime: '09:00', endTime: '12:00', editionDays: DAYS })
      expect(event.payload.slots[0].window.day).toBe('dimanche')
    })

    it('refuses a day outside the festival', () => {
      expect(() => new AddSlotToPost().execute({ post: post(), day: 'lundi', startTime: '09:00', endTime: '12:00', editionDays: DAYS }))
        .toThrow(new ValidationError('Ce jour ne fait pas partie du festival.'))
    })

    it('asks for the festival days first when none is configured', () => {
      expect(() => new AddSlotToPost().execute({ post: post(), day: 'samedi', startTime: '09:00', endTime: '12:00', editionDays: [] }))
        .toThrow(new ValidationError("Indique d'abord les jours du festival."))
    })
  })
})
