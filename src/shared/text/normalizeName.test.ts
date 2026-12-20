import { describe, it, expect } from 'vitest'
import { normalizeName } from './normalizeName'

describe('normalizeName', () => {
  it('trims, collapses spaces, lowercases and strips accents', () => {
    expect(normalizeName('  Léa   MARTIN ')).toBe('lea martin')
  })

  it('ignores accents when comparing', () => {
    expect(normalizeName('Zoé')).toBe(normalizeName('zoe'))
  })

  it('strips combining marks only: a middle dot or a lone ^ or ¨ is kept', () => {
    expect(normalizeName('Jean·ne')).not.toBe(normalizeName('Jeanne'))
    expect(normalizeName('Jean·ne')).toBe('jean·ne')
    expect(normalizeName('A^B')).toBe('a^b')
    expect(normalizeName('A¨B')).toBe('a¨b')
  })

  it('strips combining marks typed after the letter', () => {
    expect(normalizeName('Léa')).toBe('lea')
  })

  it('removes invisible characters (zero-width space, joiners, soft hyphen, BOM)', () => {
    expect(normalizeName('L​é‌a‍ ﻿Mar­tin⁠')).toBe('lea martin')
    expect(normalizeName('​ Léa ​')).toBe('lea')
  })

  it('treats a tab and a no-break space as a space', () => {
    expect(normalizeName('Léa\tMartin')).toBe('lea martin')
    expect(normalizeName('Léa Martin')).toBe('lea martin')
    expect(normalizeName(' Léa \t Martin ')).toBe('lea martin')
  })

  it('returns an empty string for an empty or blank name', () => {
    expect(normalizeName('')).toBe('')
    expect(normalizeName(' \t ​ ')).toBe('')
  })
})
