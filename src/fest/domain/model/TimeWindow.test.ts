import { describe, it, expect } from 'vitest'
import { TimeWindow } from './TimeWindow'
import { ValidationError } from '../errors/ValidationError'

describe('Fest TimeWindow', () => {
  it('trims and lowercases the day', () => {
    expect(new TimeWindow(' Samedi ', '10:00', '12:00').day).toBe('samedi')
  })

  it('requires a day', () => {
    expect(() => new TimeWindow('  ', '10:00', '12:00')).toThrow(ValidationError)
  })

  it('requires HH:MM times', () => {
    expect(() => new TimeWindow('samedi', '9h', '12:00')).toThrow(ValidationError)
    expect(() => new TimeWindow('samedi', '10:00', '25:00')).toThrow(ValidationError)
  })

  it('requires the start before the end', () => {
    expect(() => new TimeWindow('samedi', '12:00', '10:00')).toThrow(ValidationError)
    expect(() => new TimeWindow('samedi', '10:00', '10:00')).toThrow(ValidationError)
  })

  it('fromJSON replays a legacy window as stored', () => {
    const window = TimeWindow.fromJSON({ day: 'saturday', startTime: '9h', endTime: '10h' })
    expect(window.toJSON()).toEqual({ day: 'saturday', startTime: '9h', endTime: '10h' })
  })
})
