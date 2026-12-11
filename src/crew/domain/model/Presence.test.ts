import { describe, it, expect } from 'vitest'
import { presenceOn, covers, assertValidPresence, type Presence } from './Presence'
import { ValidationError } from '../errors/ValidationError'

describe('presenceOn', () => {
  it('a day absent from the map (or an undefined map) is allDay', () => {
    expect(presenceOn({}, 'samedi')).toEqual({ kind: 'allDay' })
    expect(presenceOn(undefined, 'samedi')).toEqual({ kind: 'allDay' })
  })

  it('returns the stored presence', () => {
    expect(presenceOn({ samedi: { kind: 'absent' } }, 'samedi')).toEqual({ kind: 'absent' })
  })

  it('ignores prototype keys', () => {
    expect(presenceOn({}, 'constructor')).toEqual({ kind: 'allDay' })
  })
})

describe('covers', () => {
  const range: Presence = { kind: 'range', from: '14:00', to: '17:00' }

  it('allDay covers everything, absent covers nothing', () => {
    expect(covers({ kind: 'allDay' }, { startTime: '00:00', endTime: '23:59' })).toBe(true)
    expect(covers({ kind: 'absent' }, { startTime: '10:00', endTime: '11:00' })).toBe(false)
  })

  it('a range must contain the whole window', () => {
    expect(covers(range, { startTime: '16:00', endTime: '18:00' })).toBe(false)
    expect(covers(range, { startTime: '14:00', endTime: '16:00' })).toBe(true)
    expect(covers(range, { startTime: '14:00', endTime: '17:00' })).toBe(true)
    expect(covers(range, { startTime: '13:00', endTime: '15:00' })).toBe(false)
  })
})

describe('assertValidPresence', () => {
  it('accepts the three kinds', () => {
    expect(() => assertValidPresence({ kind: 'absent' })).not.toThrow()
    expect(() => assertValidPresence({ kind: 'allDay' })).not.toThrow()
    expect(() => assertValidPresence({ kind: 'range', from: '14:00', to: '17:00' })).not.toThrow()
  })

  it('refuses a reversed or empty range', () => {
    expect(() => assertValidPresence({ kind: 'range', from: '17:00', to: '14:00' })).toThrow(ValidationError)
    expect(() => assertValidPresence({ kind: 'range', from: '14:00', to: '14:00' })).toThrow(ValidationError)
  })

  it('refuses a malformed time', () => {
    for (const [from, to] of [['9:00', '12:00'], ['09:00', '25:00'], ['09:60', '12:00'], ['abc', '12:00'], ['09:00', '12:00:00']]) {
      expect(() => assertValidPresence({ kind: 'range', from, to })).toThrow(ValidationError)
    }
  })
})
