import { describe, it, expect } from 'vitest'
import { AddSlotToPost } from './AddSlotToPost'
import { SlotAddedToPost } from '../../domain/events'
import { Post } from '../../domain/model/Post'
import { ValidationError } from '../../domain/errors/ValidationError'

describe('AddSlotToPost', () => {
  it('emits SlotAddedToPost with updated slots', () => {
    const post = Post.create('Accueil', 2).toJSON()
    const event = new AddSlotToPost().execute({ post, day: 'samedi', startTime: '09:00', endTime: '12:00' })
    expect(event).toBeInstanceOf(SlotAddedToPost)
    expect(event.payload.slots).toHaveLength(1)
    expect(event.payload.slots[0].window.day).toBe('samedi')
  })

  it('throws when startTime >= endTime', () => {
    const post = Post.create('Accueil', 2).toJSON()
    expect(() => new AddSlotToPost().execute({ post, day: 'samedi', startTime: '12:00', endTime: '09:00' })).toThrow()
  })

  it.each([
    { day: '', startTime: '09:00', endTime: '12:00' },
    { day: 'samedi', startTime: '', endTime: '12:00' },
    { day: 'samedi', startTime: '09:00', endTime: '' },
    { day: 'samedi', startTime: '9h', endTime: '12:00' },
  ])('rejects malformed input %j', input => {
    const post = Post.create('Accueil', 2).toJSON()
    expect(() => new AddSlotToPost().execute({ post, ...input })).toThrow(ValidationError)
  })

  it('trims the day', () => {
    const post = Post.create('Accueil', 2).toJSON()
    const event = new AddSlotToPost().execute({ post, day: 'samedi ', startTime: '09:00', endTime: '12:00' })
    expect(event.payload.slots[0].window.day).toBe('samedi')
  })

  it('still works when the post holds an old malformed slot (lenient replay)', () => {
    const post = { ...Post.create('Accueil', 2).toJSON(), slots: [{ id: 's-old', postId: 'p', window: { day: '', startTime: '', endTime: '' } }] }
    const event = new AddSlotToPost().execute({ post, day: 'samedi', startTime: '09:00', endTime: '12:00' })
    expect(event.payload.slots).toHaveLength(2)
  })
})
