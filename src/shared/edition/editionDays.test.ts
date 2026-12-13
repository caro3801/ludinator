import { describe, it, expect } from 'vitest'
import { dayNameOf, festivalDays, dateOfDay, frenchDateLabel, isIsoDate } from './editionDays'

describe('dayNameOf', () => {
  it('names the weekday in French, lowercase', () => {
    expect(dayNameOf('2026-07-04')).toBe('samedi')
    expect(dayNameOf('2026-07-05')).toBe('dimanche')
    expect(dayNameOf('2026-07-06')).toBe('lundi')
  })
})

describe('isIsoDate', () => {
  it('accepts real dates only', () => {
    expect(isIsoDate('2026-07-04')).toBe(true)
    expect(isIsoDate('2024-02-29')).toBe(true)
    expect(isIsoDate('2026-02-30')).toBe(false)
    expect(isIsoDate('2026-7-4')).toBe(false)
    expect(isIsoDate('nope')).toBe(false)
  })
})

describe('festivalDays', () => {
  it('uses the sorted edition dates when configured', () => {
    expect(festivalDays(['2026-07-05', '2026-07-04'], [])).toEqual([
      { name: 'samedi', date: '2026-07-04' },
      { name: 'dimanche', date: '2026-07-05' },
    ])
  })
  it('falls back to the distinct slot days, ordered, without dates', () => {
    expect(festivalDays([], ['dimanche', 'samedi', 'samedi'])).toEqual([
      { name: 'samedi', date: null },
      { name: 'dimanche', date: null },
    ])
  })
})

describe('dateOfDay', () => {
  const days = festivalDays(['2026-07-04'], [])
  it('finds the date of a day name', () => {
    expect(dateOfDay(days, 'samedi')).toBe('2026-07-04')
  })
  it('returns null for an unknown day or a day without date', () => {
    expect(dateOfDay(days, 'dimanche')).toBeNull()
    expect(dateOfDay(festivalDays([], ['samedi']), 'samedi')).toBeNull()
  })
})

describe('frenchDateLabel', () => {
  it('writes the weekday, day, month and optionally the year', () => {
    expect(frenchDateLabel('2026-07-04', { year: true })).toBe('samedi 4 juillet 2026')
    expect(frenchDateLabel('2026-07-04', { year: false })).toBe('samedi 4 juillet')
  })
  it('has no leading zero and uses French month names', () => {
    expect(frenchDateLabel('2026-02-01', { year: false })).toBe('dimanche 1 février')
    expect(frenchDateLabel('2026-12-31', { year: true })).toBe('jeudi 31 décembre 2026')
    expect(frenchDateLabel('2026-08-15', { year: false })).toBe('samedi 15 août')
  })
})
