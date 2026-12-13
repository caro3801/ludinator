import { describe, it, expect } from 'vitest'
import { SetEditionDays } from './SetEditionDays'
import { EditionDaysSet } from '../../domain/events'
import { Post } from '../../domain/model/Post'
import { TimeWindow } from '../../domain/model/TimeWindow'
import { ValidationError } from '../../domain/errors/ValidationError'

describe('SetEditionDays', () => {
  it('returns EditionDaysSet with the dates sorted', () => {
    const event = new SetEditionDays().execute({ dates: ['2026-07-05', '2026-07-04'], posts: [], currentDates: [], otherSlotDays: [] })
    expect(event).toBeInstanceOf(EditionDaysSet)
    expect(event.payload).toEqual({ dates: ['2026-07-04', '2026-07-05'] })
  })

  it('accepts an empty list (back to days deduced from the slots)', () => {
    expect(new SetEditionDays().execute({ dates: [], posts: [], currentDates: [], otherSlotDays: [] }).payload).toEqual({ dates: [] })
  })

  it('refuses two dates with the same weekday', () => {
    expect(() => new SetEditionDays().execute({ dates: ['2026-07-04', '2026-07-11'], posts: [], currentDates: [], otherSlotDays: [] }))
      .toThrow(new ValidationError('Deux jours portent le même nom'))
  })

  it('refuses a duplicated date', () => {
    expect(() => new SetEditionDays().execute({ dates: ['2026-07-04', '2026-07-04'], posts: [], currentDates: [], otherSlotDays: [] })).toThrow(ValidationError)
  })

  it('refuses invalid dates', () => {
    expect(() => new SetEditionDays().execute({ dates: ['2026-02-30'], posts: [], currentDates: [], otherSlotDays: [] })).toThrow(ValidationError)
    expect(() => new SetEditionDays().execute({ dates: ['04/07/2026'], posts: [], currentDates: [], otherSlotDays: [] })).toThrow(ValidationError)
  })

  describe('days still holding slots', () => {
    const postWith = (...days: string[]) => {
      const post = Post.create('Accueil', 1)
      days.forEach((day, i) => post.addSlot(new TimeWindow(day, `0${i + 1}:00`, `0${i + 1}:30`)))
      return post.toJSON()
    }

    it('refuses removing a day that still has slots, counting them across posts', () => {
      expect(() => new SetEditionDays().execute({ dates: ['2026-07-05'], posts: [postWith('samedi', 'samedi'), postWith('samedi')], currentDates: ['2026-07-04'], otherSlotDays: [] }))
        .toThrow(new ValidationError('Ce jour a encore 3 créneaux : supprime-les ou déplace-les d\'abord.'))
    })

    it('counts Fest slots with Crew slots', () => {
      expect(() => new SetEditionDays().execute({ dates: ['2026-07-05'], posts: [postWith('samedi')], currentDates: ['2026-07-04'], otherSlotDays: ['samedi', ' Samedi '] }))
        .toThrow(new ValidationError('Ce jour a encore 3 créneaux : supprime-les ou déplace-les d\'abord.'))
    })

    it('refuses removing a day held only by a Fest slot', () => {
      expect(() => new SetEditionDays().execute({ dates: ['2026-07-05'], posts: [], currentDates: ['2026-07-04'], otherSlotDays: ['samedi'] }))
        .toThrow(new ValidationError('Ce jour a encore 1 créneau : supprime-les ou déplace-les d\'abord.'))
    })

    it('uses the singular for one slot', () => {
      expect(() => new SetEditionDays().execute({ dates: ['2026-07-05'], posts: [postWith('samedi')], currentDates: ['2026-07-04'], otherSlotDays: [] }))
        .toThrow(new ValidationError('Ce jour a encore 1 créneau : supprime-les ou déplace-les d\'abord.'))
    })

    it('accepts removing a day with no slot, and keeping covered days', () => {
      expect(new SetEditionDays().execute({ dates: ['2026-07-04'], posts: [postWith('samedi')], currentDates: ['2026-07-04'], otherSlotDays: [] }).payload).toEqual({ dates: ['2026-07-04'] })
    })

    it('refuses emptying the days while slots exist', () => {
      expect(() => new SetEditionDays().execute({ dates: [], posts: [postWith('samedi')], currentDates: ['2026-07-04'], otherSlotDays: [] })).toThrow(ValidationError)
    })

    it('does not block on slots whose day was never covered (legacy data, no days yet)', () => {
      const posts = [postWith('samedi', 'dimanche')]
      expect(new SetEditionDays().execute({ dates: ['2026-07-04'], posts, currentDates: [], otherSlotDays: [] }).payload).toEqual({ dates: ['2026-07-04'] })
      expect(new SetEditionDays().execute({ dates: ['2026-07-04', '2026-07-05'], posts, currentDates: ['2026-07-04'], otherSlotDays: [] }).payload)
        .toEqual({ dates: ['2026-07-04', '2026-07-05'] })
    })

    it('still refuses removing a covered day while keeping another, ignoring uncovered legacy slots', () => {
      expect(() => new SetEditionDays().execute({ dates: ['2026-07-05'], posts: [postWith('samedi', 'lundi')], currentDates: ['2026-07-04', '2026-07-05'], otherSlotDays: [] }))
        .toThrow(new ValidationError('Ce jour a encore 1 créneau : supprime-les ou déplace-les d\'abord.'))
    })

    it('matches stored days without trim or case', () => {
      expect(() => new SetEditionDays().execute({ dates: ['2026-07-05'], posts: [postWith(' Samedi ')], currentDates: ['2026-07-04'], otherSlotDays: [] }))
        .toThrow(ValidationError)
    })
  })
})
