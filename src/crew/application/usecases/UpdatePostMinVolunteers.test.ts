import { describe, it, expect } from 'vitest'
import { UpdatePostMinVolunteers } from './UpdatePostMinVolunteers'
import { PostMinVolunteersUpdated } from '../../domain/events'
import { ValidationError } from '../../domain/errors/ValidationError'
import { Post } from '../../domain/model/Post'

const post = () => Post.create('Accueil', 2).toJSON()

describe('UpdatePostMinVolunteers', () => {
  it('returns PostMinVolunteersUpdated', () => {
    const p = post()
    const event = new UpdatePostMinVolunteers().execute({ post: p, minVolunteers: 3 })
    expect(event).toBeInstanceOf(PostMinVolunteersUpdated)
    expect(event.aggregateId).toBe(p.id)
    expect(event.payload).toEqual({ postId: p.id, minVolunteers: 3 })
  })

  it.each([0, -1, 1.5, NaN])('refuses %s', (minVolunteers) => {
    expect(() => new UpdatePostMinVolunteers().execute({ post: post(), minVolunteers })).toThrow(ValidationError)
  })
})
