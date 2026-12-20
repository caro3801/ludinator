import { describe, expect, it } from 'vitest'
import { ConflictError } from '../../../domain/errors/ConflictError'
import { refusalMessage } from './refusals'

describe('refusalMessage', () => {
  it.each([
    ['minVolunteers must be a positive integer', "Le minimum doit être un nombre entier d'au moins 1."],
    ['startTime must be before endTime', "L'heure de fin doit suivre l'heure de début."],
    ['day is required', 'Indique le jour.'],
    ['Day is required', 'Indique le jour.'],
    ['startTime must be HH:MM', 'Heure invalide.'],
    ['endTime must be HH:MM', 'Heure invalide.'],
    ['Presence range times must be HH:MM', 'Heure invalide.'],
    ['Presence range: from must be before to', "L'heure de fin doit suivre l'heure de début."],
    ['already assigned', 'Déjà affecté·e à ce créneau.'],
    ['location must be at most 120 characters', 'Le lieu ne doit pas dépasser 120 caractères.'],
    ['Post name must not be empty', 'Le nom est obligatoire.'],
    ['Volunteer name must not be empty', 'Le nom est obligatoire.'],
    ['Post not found: p-1', "Cet élément n'existe plus."],
    ['Volunteer not found: v-1', "Cet élément n'existe plus."],
    ['Slot not found: s-1', "Cet élément n'existe plus."],
    ['Source post not found: p-1', "Cet élément n'existe plus."],
    ['Target post not found: p-1', "Cet élément n'existe plus."],
    ['Assignment not found: a-1', "Cet élément n'existe plus."],
    ['No schedule found', "Cet élément n'existe plus."],
    ['bad-request', 'Action impossible.'],
    ['internal', 'Action impossible.'],
    ['Unknown action: Foo', 'Action impossible.'],
    ['something new', 'Action impossible.'],
  ])('%j → %j', (raw, french) => {
    expect(refusalMessage(new Error(raw))).toBe(french)
  })

  it('keeps the French messages already written by the domain', () => {
    expect(refusalMessage(new Error('Un bénévole avec le nom "Léa" existe déjà.'))).toBe('Un bénévole avec le nom "Léa" existe déjà.')
    expect(refusalMessage(new Error('Nom trop long (100 caractères maximum).'))).toBe('Nom trop long (100 caractères maximum).')
  })

  it.each([
    'Ce jour ne fait pas partie du festival.',
    "Indique d'abord les jours du festival.",
    "Ce jour a encore 3 créneaux : supprime-les ou déplace-les d'abord.",
    "Ce jour a encore 1 créneau : supprime-les ou déplace-les d'abord.",
  ])('keeps the festival-day refusal %j as it is', raw => {
    expect(refusalMessage(new Error(raw))).toBe(raw)
  })

  it('says the connection was lost', () => {
    expect(refusalMessage(new Error('connection-lost'))).toBe('Connexion perdue, réessaie.')
  })

  it('returns null for forbidden, which the shell announces', () => {
    expect(refusalMessage(new Error('forbidden'))).toBeNull()
  })

  it('accepts a non-Error rejection', () => {
    expect(refusalMessage('already assigned')).toBe('Déjà affecté·e à ce créneau.')
  })

  it('gives a generic French message for a conflict (callers name the volunteer themselves)', () => {
    const err = new ConflictError('v-1', { day: 'samedi', startTime: '09:00', endTime: '10:00' })
    expect(refusalMessage(err)).toBe('Ce bénévole serait sur deux créneaux en même temps.')
  })
})
