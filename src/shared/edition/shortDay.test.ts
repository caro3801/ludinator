import { describe, expect, it } from 'vitest'
import { shortDay } from './shortDay'

describe('shortDay', () => {
  it('keeps the first three letters, the first capitalised', () => {
    expect(shortDay('samedi')).toBe('Sam')
    expect(shortDay('DIMANCHE')).toBe('Dim')
    expect(shortDay('friday')).toBe('Fri')
    expect(shortDay('')).toBe('')
  })
})
