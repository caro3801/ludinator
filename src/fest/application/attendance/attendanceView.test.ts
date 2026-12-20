import { describe, expect, it } from 'vitest'
import { attendanceView, defaultDay, shortDayLabel } from './attendanceView'
import { fixtureAttendance, fixtureEditionDays, onJuly } from './fixtureAttendance'

describe('attendanceView', () => {
  const days = attendanceView(fixtureAttendance, fixtureEditionDays)

  it('lists the festival days with entries in date order, then the other dates', () => {
    expect(days.map(d => [d.date, d.label, d.festival])).toEqual([
      ['2026-07-04', 'Samedi 4 juillet', true],
      ['2026-07-05', 'Dimanche 5 juillet', true],
      ['2026-07-02', 'Jeudi 2 juillet', false],
    ])
  })

  it('groups by local hour from the first to the last hour with entries, empty hours at 0', () => {
    const saturday = days[0]
    expect(saturday.hours).toEqual([
      { hour: 14, label: '14 h–15 h', adults: 4, children: 1, total: 5 },
      { hour: 15, label: '15 h–16 h', adults: 0, children: 0, total: 0 },
      { hour: 16, label: '16 h–17 h', adults: 0, children: 1, total: 1 },
    ])
    expect(saturday.total).toBe(6)
  })

  it('counts an entry clicked at 00:30 under the next date, hour « 00 h–01 h »', () => {
    expect(days[1].hours).toEqual([{ hour: 0, label: '00 h–01 h', adults: 1, children: 0, total: 1 }])
    expect(days[1].total).toBe(1)
  })

  it('keeps a date out of the festival, last, with its entries', () => {
    expect(days[2]).toMatchObject({ date: '2026-07-02', festival: false, total: 1 })
    expect(days[2].hours).toEqual([{ hour: 10, label: '10 h–11 h', adults: 1, children: 0, total: 1 }])
  })

  it('pads one-digit hours and ends the last hour at « 00 h »', () => {
    const late = attendanceView([
      { id: 'x', adults: 1, children: 0, recordedAt: onJuly(4, 9, 0) },
      { id: 'y', adults: 0, children: 2, recordedAt: onJuly(4, 23, 59) },
    ], fixtureEditionDays)
    const labels = late[0].hours.map(h => h.label)
    expect(labels[0]).toBe('09 h–10 h')
    expect(labels.at(-1)).toBe('23 h–00 h')
    expect(labels).toHaveLength(15)
  })

  it('skips the festival days without entries', () => {
    const one = attendanceView([{ id: 'x', adults: 1, children: 0, recordedAt: onJuly(5, 11, 0) }], fixtureEditionDays)
    expect(one.map(d => d.date)).toEqual(['2026-07-05'])
  })

  it('marks no date out of the festival while the festival days are unknown, dates in order', () => {
    expect(attendanceView(fixtureAttendance, []).map(d => [d.date, d.festival])).toEqual([
      ['2026-07-02', true],
      ['2026-07-04', true],
      ['2026-07-05', true],
    ])
  })

  it('sorts the festival days by date even when given out of order', () => {
    expect(attendanceView(fixtureAttendance, ['2026-07-05', '2026-07-04']).map(d => d.date))
      .toEqual(['2026-07-04', '2026-07-05', '2026-07-02'])
  })

  it('returns no day without entries', () => {
    expect(attendanceView([], fixtureEditionDays)).toEqual([])
  })
})

describe('defaultDay', () => {
  const days = attendanceView(fixtureAttendance, fixtureEditionDays)

  it('picks today when it has entries', () => {
    expect(defaultDay(days, '2026-07-05')).toBe('2026-07-05')
    expect(defaultDay(days, '2026-07-02')).toBe('2026-07-02')
  })

  it('else picks the last festival date with entries', () => {
    expect(defaultDay(days, '2026-08-01')).toBe('2026-07-05')
  })

  it('else picks the first date', () => {
    const outside = attendanceView([{ id: 'x', adults: 1, children: 0, recordedAt: onJuly(2, 10, 0) }], fixtureEditionDays)
    expect(defaultDay(outside, '2026-08-01')).toBe('2026-07-02')
  })

  it('returns null without any day', () => {
    expect(defaultDay([], '2026-07-04')).toBeNull()
  })
})

describe('shortDayLabel', () => {
  it('abbreviates the weekday and adds the day of the month', () => {
    expect(shortDayLabel('2026-07-04')).toBe('Sam 4')
    expect(shortDayLabel('2026-07-05')).toBe('Dim 5')
    expect(shortDayLabel('2026-07-12')).toBe('Dim 12')
  })
})
