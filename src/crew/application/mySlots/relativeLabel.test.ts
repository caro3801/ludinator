import { describe, it, expect } from 'vitest'
import { relativeLabel } from './relativeLabel'

const at = (s: string) => new Date(s)

describe('relativeLabel', () => {
  const start = at('2026-07-04T18:00')
  const end = at('2026-07-04T20:00')
  it('in progress', () => expect(relativeLabel(start, end, at('2026-07-04T18:30'))).toBe("En cours · jusqu'à 20:00"))
  it('in progress at the exact start', () => expect(relativeLabel(start, end, start)).toBe("En cours · jusqu'à 20:00"))
  it('minutes, rounded up', () => {
    expect(relativeLabel(start, end, at('2026-07-04T17:40'))).toBe('Dans 20 min')
    expect(relativeLabel(start, end, at('2026-07-04T17:40:30'))).toBe('Dans 20 min')
  })
  it('hours and minutes', () => {
    expect(relativeLabel(start, end, at('2026-07-04T15:45'))).toBe('Dans 2 h 15')
    expect(relativeLabel(start, end, at('2026-07-04T16:00'))).toBe('Dans 2 h')
  })
  it('tomorrow', () => expect(relativeLabel(at('2026-07-05T12:00'), at('2026-07-05T14:00'), at('2026-07-04T21:00'))).toBe('Demain 12:00'))
  it('further away: capitalised day name', () => {
    expect(relativeLabel(at('2026-07-05T12:00'), at('2026-07-05T14:00'), at('2026-07-03T10:00'))).toBe('Dimanche 12:00')
  })
})
