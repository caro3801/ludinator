import { describe, expect, it } from 'vitest'
import { validateSlotDraft } from './slotForm'

describe('validateSlotDraft', () => {
  it('accepts a complete slot', () => {
    expect(validateSlotDraft({ day: 'samedi', startTime: '09:00', endTime: '12:00' })).toEqual({})
  })

  it('asks for each missing field under that field', () => {
    expect(validateSlotDraft({ day: ' ', startTime: '', endTime: '' })).toEqual({
      day: 'Indique le jour.',
      startTime: "Indique l'heure de début.",
      endTime: "Indique l'heure de fin.",
    })
  })

  it('flags a malformed time', () => {
    expect(validateSlotDraft({ day: 'samedi', startTime: '9h', endTime: '24:00' })).toEqual({
      startTime: 'Heure invalide.',
      endTime: 'Heure invalide.',
    })
  })

  it('puts « end before start » under Fin', () => {
    expect(validateSlotDraft({ day: 'samedi', startTime: '12:00', endTime: '12:00' })).toEqual({
      endTime: "L'heure de fin doit suivre l'heure de début.",
    })
  })
})
