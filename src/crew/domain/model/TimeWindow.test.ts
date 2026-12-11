import { describe, it, expect } from 'vitest'
import { TimeWindow } from './TimeWindow'
import { ValidationError } from '../errors/ValidationError'

describe('TimeWindow', () => {
  it('creates a valid time window', () => {
    const w = new TimeWindow('saturday', '09:00', '12:00')
    expect(w.day).toBe('saturday')
    expect(w.startTime).toBe('09:00')
    expect(w.endTime).toBe('12:00')
  })

  it('rejects startTime equal to endTime', () => {
    expect(() => new TimeWindow('saturday', '09:00', '09:00')).toThrow()
  })

  it('rejects startTime after endTime', () => {
    expect(() => new TimeWindow('saturday', '12:00', '09:00')).toThrow()
  })

  describe('validation of new input', () => {
    it('trims and lowercases the day', () => {
      expect(new TimeWindow('  Samedi ', '09:00', '12:00').day).toBe('samedi')
    })

    it('rejects an empty or blank day', () => {
      expect(() => new TimeWindow('', '09:00', '12:00')).toThrow(ValidationError)
      expect(() => new TimeWindow('   ', '09:00', '12:00')).toThrow(ValidationError)
    })

    it.each(['', '9:00', '24:00', '12:60', '12h00', ' 10:00', '10:00:00'])('rejects the time %j', bad => {
      expect(() => new TimeWindow('samedi', bad, '23:00')).toThrow(ValidationError)
      expect(() => new TimeWindow('samedi', '00:00', bad)).toThrow(ValidationError)
    })

    it('rejects non-string fields', () => {
      expect(() => new TimeWindow(undefined as unknown as string, '09:00', '12:00')).toThrow(ValidationError)
      expect(() => new TimeWindow('samedi', 9 as unknown as string, '12:00')).toThrow(ValidationError)
    })

    it('accepts the bounds 00:00 and 23:59', () => {
      expect(new TimeWindow('samedi', '00:00', '23:59').durationHours).toBeCloseTo(23.98, 2)
    })

    it('a day with stray spaces still overlaps the same day (invariant not bypassed)', () => {
      const a = new TimeWindow('samedi', '10:00', '12:00')
      const b = new TimeWindow('samedi ', '11:00', '13:00')
      expect(a.overlaps(b)).toBe(true)
    })
  })

  describe('fromJSON (replay) stays lenient', () => {
    it('does not throw on an old malformed window', () => {
      expect(() => TimeWindow.fromJSON({ day: '', startTime: '', endTime: '' })).not.toThrow()
      expect(() => TimeWindow.fromJSON({ day: 'samedi', startTime: '12:00', endTime: '09:00' })).not.toThrow()
    })

    it('normalises the day of an old window', () => {
      expect(TimeWindow.fromJSON({ day: 'Samedi ', startTime: '10:00', endTime: '12:00' }).day).toBe('samedi')
    })

    it('a later new window is validated again', () => {
      TimeWindow.fromJSON({ day: '', startTime: '', endTime: '' })
      expect(() => new TimeWindow('', '09:00', '12:00')).toThrow(ValidationError)
    })
  })

  describe('overlaps', () => {
    it('returns true for overlapping windows on the same day', () => {
      const a = new TimeWindow('saturday', '09:00', '12:00')
      const b = new TimeWindow('saturday', '11:00', '14:00')
      expect(a.overlaps(b)).toBe(true)
      expect(b.overlaps(a)).toBe(true)
    })

    it('returns true for a window contained inside another', () => {
      const a = new TimeWindow('saturday', '08:00', '18:00')
      const b = new TimeWindow('saturday', '10:00', '12:00')
      expect(a.overlaps(b)).toBe(true)
    })

    it('returns false for adjacent windows (touching, not overlapping)', () => {
      const a = new TimeWindow('saturday', '09:00', '12:00')
      const b = new TimeWindow('saturday', '12:00', '15:00')
      expect(a.overlaps(b)).toBe(false)
    })

    it('returns false for non-overlapping windows on the same day', () => {
      const a = new TimeWindow('saturday', '09:00', '11:00')
      const b = new TimeWindow('saturday', '13:00', '15:00')
      expect(a.overlaps(b)).toBe(false)
    })

    it('returns false for same times on different days', () => {
      const a = new TimeWindow('saturday', '09:00', '12:00')
      const b = new TimeWindow('sunday', '09:00', '12:00')
      expect(a.overlaps(b)).toBe(false)
    })
  })

  describe('durationHours', () => {
    it('returns whole hours', () => {
      expect(new TimeWindow('saturday', '09:00', '12:00').durationHours).toBe(3)
    })

    it('returns fractional hours', () => {
      expect(new TimeWindow('saturday', '09:30', '11:00').durationHours).toBe(1.5)
    })
  })
})
