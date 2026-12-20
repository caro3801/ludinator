import { describe, it, expect } from 'vitest'
import { CreateVolunteer, VolunteerAlreadyExistsError } from './CreateVolunteer'
import { VolunteerCreated } from '../../domain/events'

/** Plain `{ id, name }` objects, as the Crew projection holds them. */
const VOLUNTEERS = [{ id: 'v1', name: 'Léa Martin' }, { id: 'v2', name: 'Alice' }]

describe('CreateVolunteer', () => {
  it('emits VolunteerCreated with correct name', () => {
    const event = new CreateVolunteer().execute({ name: 'Bob', volunteers: [] })
    expect(event).toBeInstanceOf(VolunteerCreated)
    expect(event.payload.name).toBe('Bob')
  })

  it('throws on empty name', () => {
    expect(() => new CreateVolunteer().execute({ name: '', volunteers: [] })).toThrow()
  })

  it.each(['alice', 'ALICE', 'lea martin', 'LÉA   MARTIN', '  Léa Martin '])(
    'refuses %j: homonym of an existing volunteer (case, accents and spaces ignored)',
    (name) => {
      expect(() => new CreateVolunteer().execute({ name, volunteers: VOLUNTEERS })).toThrow(VolunteerAlreadyExistsError)
    },
  )

  it('the refusal names the cleaned input', () => {
    expect(() => new CreateVolunteer().execute({ name: '  lea   martin ', volunteers: VOLUNTEERS }))
      .toThrow('Un bénévole avec le nom "lea martin" existe déjà.')
  })

  it('allows different names', () => {
    const event = new CreateVolunteer().execute({ name: 'Bob', volunteers: VOLUNTEERS })
    expect(event.payload.name).toBe('Bob')
  })

  it('stores the name with its runs of spaces collapsed', () => {
    const event = new CreateVolunteer().execute({ name: '  Paul   Durand ', volunteers: VOLUNTEERS })
    expect(event.payload.name).toBe('Paul Durand')
  })
})
