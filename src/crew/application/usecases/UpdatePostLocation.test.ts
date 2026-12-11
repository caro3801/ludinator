import { describe, it, expect } from 'vitest'
import { UpdatePostLocation } from './UpdatePostLocation'
import { PostLocationUpdated } from '../../domain/events'
import { ValidationError } from '../../domain/errors/ValidationError'
import { Post } from '../../domain/model/Post'

const post = () => Post.create('Accueil', 2).toJSON()

describe('UpdatePostLocation', () => {
  it('returns PostLocationUpdated with the trimmed location', () => {
    const p = post()
    const event = new UpdatePostLocation().execute({ post: p, location: '  Grande tente, côté scène ' })
    expect(event).toBeInstanceOf(PostLocationUpdated)
    expect(event.aggregateId).toBe(p.id)
    expect(event.payload).toEqual({ postId: p.id, location: 'Grande tente, côté scène' })
  })

  it('an empty location clears it', () => {
    expect(new UpdatePostLocation().execute({ post: post(), location: '  ' }).payload.location).toBe('')
  })

  it('refuses 121 characters', () => {
    expect(() => new UpdatePostLocation().execute({ post: post(), location: 'a'.repeat(121) })).toThrow(ValidationError)
  })
})
