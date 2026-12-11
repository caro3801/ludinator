import { describe, it, expect } from 'vitest'
import { normalizeName } from './normalizeName'

describe('normalizeName', () => {
  it('trims, collapses spaces, lowercases and strips accents', () => {
    expect(normalizeName('  Léa   MARTIN ')).toBe('lea martin')
  })

  it('ignores accents when comparing', () => {
    expect(normalizeName('Zoé')).toBe(normalizeName('zoe'))
  })
})
