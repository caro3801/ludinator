import { describe, it, expect } from 'vitest'
import { CopySlotsToPost } from './CopySlotsToPost'
import { SlotsCopiedToPost } from '../../domain/events'
import { Post } from '../../domain/model/Post'
import { ValidationError } from '../../domain/errors/ValidationError'
import { TimeWindow } from '../../domain/model/TimeWindow'

// 2026-07-04 is a samedi.
const DAYS = ['2026-07-04']

describe('CopySlotsToPost', () => {
  it('copies all slots from source to target post', () => {
    const sourcePost = Post.create('Source', 1)
    sourcePost.addSlot(new TimeWindow('samedi', '09:00', '12:00'))
    sourcePost.addSlot(new TimeWindow('samedi', '14:00', '18:00'))
    const targetPost = Post.create('Target', 1)
    
    const event = new CopySlotsToPost().execute({
      sourcePost: sourcePost.toJSON(),
      targetPost: targetPost.toJSON(),
      editionDays: DAYS,
    })
    
    expect(event).toBeInstanceOf(SlotsCopiedToPost)
    expect(event.payload.sourcePost.slots).toHaveLength(2)
    expect(event.payload.targetPost.slots).toHaveLength(2)
  })

  it('ignores duplicate slots already in target post', () => {
    const sourcePost = Post.create('Source', 1)
    sourcePost.addSlot(new TimeWindow('samedi', '09:00', '12:00'))
    sourcePost.addSlot(new TimeWindow('samedi', '14:00', '18:00'))
    
    const targetPost = Post.create('Target', 1)
    targetPost.addSlot(new TimeWindow('samedi', '09:00', '12:00'))
    
    const event = new CopySlotsToPost().execute({
      sourcePost: sourcePost.toJSON(),
      targetPost: targetPost.toJSON(),
      editionDays: DAYS,
    })
    
    expect(event).toBeInstanceOf(SlotsCopiedToPost)
    expect(event.payload.targetPost.slots).toHaveLength(2)
    expect(event.payload.copiedSlotCount).toBe(1)
  })

  it('refuses, copying nothing, when a source slot is on a day outside the festival (legacy data)', () => {
    const sourcePost = Post.create('Source', 1)
    sourcePost.addSlot(new TimeWindow('samedi', '09:00', '12:00'))
    sourcePost.addSlot(new TimeWindow('lundi', '09:00', '12:00'))
    const targetPost = Post.create('Target', 1)
    expect(() => new CopySlotsToPost().execute({ sourcePost: sourcePost.toJSON(), targetPost: targetPost.toJSON(), editionDays: DAYS }))
      .toThrow(new ValidationError('Ce jour ne fait pas partie du festival.'))
  })

  it('asks for the festival days first when none is configured', () => {
    const sourcePost = Post.create('Source', 1)
    sourcePost.addSlot(new TimeWindow('samedi', '09:00', '12:00'))
    expect(() => new CopySlotsToPost().execute({ sourcePost: sourcePost.toJSON(), targetPost: Post.create('Target', 1).toJSON(), editionDays: [] }))
      .toThrow(new ValidationError("Indique d'abord les jours du festival."))
  })
})
