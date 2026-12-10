import { describe, it, expect } from 'vitest'
import { contrastRatio, relativeLuminance } from './contrast'

describe('contrastRatio', () => {
  it('returns 21 for black on white', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBe(21)
  })

  it('returns 1 for identical colours', () => {
    expect(contrastRatio('#ffffff', '#ffffff')).toBe(1)
  })

  it('is order-independent and accepts short hex', () => {
    expect(contrastRatio('#fff', '#000')).toBe(21)
  })

  it('reports the AA grey reference at 4.54', () => {
    expect(contrastRatio('#767676', '#ffffff')).toBe(4.54)
  })

  it('reports just-below-AA grey at 4.48', () => {
    expect(contrastRatio('#777777', '#ffffff')).toBe(4.48)
  })

  it('throws on invalid hex', () => {
    expect(() => contrastRatio('indigo', '#fff')).toThrow('Invalid hex color: indigo')
  })
})

describe('relativeLuminance', () => {
  it('is 0 for black and 1 for white', () => {
    expect(relativeLuminance('#000000')).toBe(0)
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 10)
  })

  it('throws on invalid hex', () => {
    expect(() => relativeLuminance('#12345')).toThrow('Invalid hex color: #12345')
  })
})
