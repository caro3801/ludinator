import { describe, it, expect } from 'vitest'
import { CURRENT_EDITION } from './edition'

describe('CURRENT_EDITION', () => {
  it('is the single edition constant', () => {
    expect(CURRENT_EDITION).toEqual({ id: 'edition-2026', label: 'Édition 2026' })
  })
})
