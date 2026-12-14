import { describe, it, expect } from 'vitest'
import { AddSlotToActivity } from './AddSlotToActivity'
import { SlotAddedToActivity } from '../../domain/events'
import { ValidationError } from '../../domain/errors/ValidationError'
import { Activity } from '../../domain/model/Activity'

const DAYS = ['2026-07-04'] // a samedi

describe('AddSlotToActivity', () => {
  it('emits SlotAddedToActivity with updated slots', () => {
    const activity = Activity.create('Quiz').toJSON() as { id: string; name: string; location: string | null; slots: unknown[] }
    const event = new AddSlotToActivity().execute({ activity, day: 'samedi', startTime: '10:00', endTime: '12:00', editionDays: DAYS })
    expect(event).toBeInstanceOf(SlotAddedToActivity)
    expect((event.payload as { slots: unknown[] }).slots).toHaveLength(1)
    expect((event.payload as { slots: { window: { day: string } }[] }).slots[0].window.day).toBe('samedi')
  })

  it('stores optional min and max participants', () => {
    const activity = Activity.create('Quiz').toJSON() as { id: string; name: string; location: string | null; slots: unknown[] }
    const event = new AddSlotToActivity().execute({ activity, day: 'samedi', startTime: '10:00', endTime: '12:00', editionDays: DAYS, min: 5, max: 30 })
    expect((event.payload as { slots: { minParticipants: number; maxParticipants: number }[] }).slots[0].minParticipants).toBe(5)
    expect((event.payload as { slots: { minParticipants: number; maxParticipants: number }[] }).slots[0].maxParticipants).toBe(30)
  })

  it('throws when startTime >= endTime', () => {
    const activity = Activity.create('Quiz').toJSON() as { id: string; name: string; location: string | null; slots: unknown[] }
    expect(() => new AddSlotToActivity().execute({ activity, day: 'samedi', startTime: '12:00', endTime: '09:00', editionDays: DAYS })).toThrow()
  })

  it('normalises the day', () => {
    const activity = Activity.create('Quiz').toJSON() as { id: string; name: string; location: string | null; slots: unknown[] }
    const event = new AddSlotToActivity().execute({ activity, day: 'Samedi ', startTime: '10:00', endTime: '12:00', editionDays: DAYS })
    expect((event.payload as { slots: { window: { day: string } }[] }).slots[0].window.day).toBe('samedi')
  })

  it('asks for the festival days first when none is configured', () => {
    const activity = Activity.create('Quiz').toJSON() as { id: string; name: string; location: string | null; slots: unknown[] }
    expect(() => new AddSlotToActivity().execute({ activity, day: 'samedi', startTime: '10:00', endTime: '12:00', editionDays: [] }))
      .toThrow(new ValidationError("Indique d'abord les jours du festival."))
  })

  it('refuses a day outside the festival', () => {
    const activity = Activity.create('Quiz').toJSON() as { id: string; name: string; location: string | null; slots: unknown[] }
    expect(() => new AddSlotToActivity().execute({ activity, day: 'lundi', startTime: '10:00', endTime: '12:00', editionDays: DAYS }))
      .toThrow(new ValidationError('Ce jour ne fait pas partie du festival.'))
  })

  it('refuses a malformed time', () => {
    const activity = Activity.create('Quiz').toJSON() as { id: string; name: string; location: string | null; slots: unknown[] }
    expect(() => new AddSlotToActivity().execute({ activity, day: 'samedi', startTime: '9h', endTime: '12:00', editionDays: DAYS })).toThrow(ValidationError)
  })
})
