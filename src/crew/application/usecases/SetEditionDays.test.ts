import { describe, it, expect } from 'vitest'
import { SetEditionDays } from './SetEditionDays'
import { EditionDaysSet } from '../../domain/events'
import { ValidationError } from '../../domain/errors/ValidationError'

describe('SetEditionDays', () => {
  it('returns EditionDaysSet with the dates sorted', () => {
    const event = new SetEditionDays().execute({ dates: ['2026-07-05', '2026-07-04'] })
    expect(event).toBeInstanceOf(EditionDaysSet)
    expect(event.payload).toEqual({ dates: ['2026-07-04', '2026-07-05'] })
  })

  it('accepts an empty list (back to days deduced from the slots)', () => {
    expect(new SetEditionDays().execute({ dates: [] }).payload).toEqual({ dates: [] })
  })

  it('refuses two dates with the same weekday', () => {
    expect(() => new SetEditionDays().execute({ dates: ['2026-07-04', '2026-07-11'] }))
      .toThrow(new ValidationError('Deux jours portent le même nom'))
  })

  it('refuses a duplicated date', () => {
    expect(() => new SetEditionDays().execute({ dates: ['2026-07-04', '2026-07-04'] })).toThrow(ValidationError)
  })

  it('refuses invalid dates', () => {
    expect(() => new SetEditionDays().execute({ dates: ['2026-02-30'] })).toThrow(ValidationError)
    expect(() => new SetEditionDays().execute({ dates: ['04/07/2026'] })).toThrow(ValidationError)
  })
})
