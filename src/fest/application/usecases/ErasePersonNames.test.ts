import { describe, it, expect } from 'vitest'
import { ErasePersonNames } from './ErasePersonNames'
import { PersonNamesErased } from '../../domain/events'

describe('ErasePersonNames', () => {
  it('emits PersonNamesErased with no aggregate and an empty payload', () => {
    const event = new ErasePersonNames().execute()
    expect(event).toBeInstanceOf(PersonNamesErased)
    expect(event.aggregateId).toBeNull()
    expect(event.payload).toEqual({})
  })
})
