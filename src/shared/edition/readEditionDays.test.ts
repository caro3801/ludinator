import { describe, expect, it } from 'vitest'
import { readEditionDays } from './readEditionDays'

describe('readEditionDays', () => {
  it('keeps only ISO dates', () => {
    expect(readEditionDays({ editionDays: ['2026-07-04', 'x'] })).toEqual(['2026-07-04'])
  })
  it('returns [] for null, undefined, a missing or malformed field', () => {
    expect(readEditionDays(null)).toEqual([])
    expect(readEditionDays(undefined)).toEqual([])
    expect(readEditionDays({})).toEqual([])
    expect(readEditionDays({ editionDays: 'nope' })).toEqual([])
    expect(readEditionDays('x')).toEqual([])
  })
  it('ignores non-string entries and impossible dates', () => {
    expect(readEditionDays({ editionDays: [4, null, '2026-02-30', '2026-07-05'] })).toEqual(['2026-07-05'])
  })
})
