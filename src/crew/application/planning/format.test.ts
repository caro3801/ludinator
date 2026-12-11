import { describe, it, expect } from 'vitest'
import { shortDayLabel, capitalize, formatHours } from './format'

describe('format', () => {
  it('shortDayLabel', () => {
    expect(shortDayLabel('vendredi')).toBe('Ven')
    expect(shortDayLabel('samedi')).toBe('Sam')
    expect(shortDayLabel('dimanche')).toBe('Dim')
    expect(shortDayLabel('lundi')).toBe('Lun')
    expect(shortDayLabel('friday')).toBe('Fri')
  })
  it('capitalize', () => {
    expect(capitalize('samedi')).toBe('Samedi')
    expect(capitalize('')).toBe('')
  })
  it('formatHours', () => {
    expect(formatHours(2)).toBe('2 h')
    expect(formatHours(6.5)).toBe('6 h 30')
    expect(formatHours(0)).toBe('0 h')
    expect(formatHours(1 + 1 / 60)).toBe('1 h 01')
    expect(formatHours(0.5)).toBe('0 h 30')
  })
})
