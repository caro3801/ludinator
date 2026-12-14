import { describe, expect, it } from 'vitest'
import { parseFestSection } from './festSection'

describe('parseFestSection', () => {
  it('keeps the three known sections', () => {
    expect(parseFestSection('programme')).toBe('programme')
    expect(parseFestSection('entries')).toBe('entries')
    expect(parseFestSection('attendance')).toBe('attendance')
  })

  it('falls back to « programme » for anything else', () => {
    for (const value of [null, undefined, '', 'unknown', 42, {}]) expect(parseFestSection(value)).toBe('programme')
  })
})
