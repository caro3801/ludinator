import { describe, it, expect } from 'vitest'
import { connectionLabel } from './connectionLabel'

describe('connectionLabel', () => {
  it('is null when connected with an empty queue', () => {
    expect(connectionLabel({ connected: true, queueLength: 0 })).toBeNull()
  })
  it('says offline without queue', () => {
    expect(connectionLabel({ connected: false, queueLength: 0 })).toBe('Hors ligne')
  })
  it('pluralises the offline queue', () => {
    expect(connectionLabel({ connected: false, queueLength: 1 })).toBe('Hors ligne — 1 action en attente')
    expect(connectionLabel({ connected: false, queueLength: 3 })).toBe('Hors ligne — 3 actions en attente')
  })
  it('pluralises the syncing queue', () => {
    expect(connectionLabel({ connected: true, queueLength: 1 })).toBe('Synchronisation — 1 action')
    expect(connectionLabel({ connected: true, queueLength: 2 })).toBe('Synchronisation — 2 actions')
  })
})
