import { describe, it, expect } from 'vitest'
import { UpdateVolunteerName } from './UpdateVolunteerName'
import { VolunteerAlreadyExistsError } from './CreateVolunteer'
import { VolunteerNameUpdated } from '../../domain/events'
import { Volunteer } from '../../domain/model/Volunteer'

const LEA = { id: 'v1', name: 'Léa Martin' }
const PAUL = { id: 'v2', name: 'Paul Durand' }
const VOLUNTEERS = [LEA, PAUL]

describe('UpdateVolunteerName', () => {
  it('emits VolunteerNameUpdated with new name', () => {
    const volunteer = Volunteer.create('Alice').toJSON()
    const event = new UpdateVolunteerName().execute({ volunteer, name: 'Bob', volunteers: [volunteer] })
    expect(event).toBeInstanceOf(VolunteerNameUpdated)
    expect(event.payload.name).toBe('Bob')
  })

  it('throws on empty name', () => {
    const volunteer = Volunteer.create('Alice').toJSON()
    expect(() => new UpdateVolunteerName().execute({ volunteer, name: '', volunteers: [volunteer] })).toThrow()
  })

  it("refuses another volunteer's name, case and accents ignored", () => {
    expect(() => new UpdateVolunteerName().execute({ volunteer: LEA, name: 'paul DURAND', volunteers: VOLUNTEERS }))
      .toThrow(VolunteerAlreadyExistsError)
    expect(() => new UpdateVolunteerName().execute({ volunteer: PAUL, name: 'Lea Martin', volunteers: VOLUNTEERS }))
      .toThrow('Un bénévole avec le nom "Lea Martin" existe déjà.')
  })

  it('allows renaming oneself to the same name with another case or accents', () => {
    const event = new UpdateVolunteerName().execute({ volunteer: LEA, name: 'LEA  martin', volunteers: VOLUNTEERS })
    expect(event.payload).toEqual({ id: 'v1', name: 'LEA martin' })
  })

  it('refuses a name longer than 100 characters', () => {
    expect(() => new UpdateVolunteerName().execute({ volunteer: LEA, name: 'a'.repeat(101), volunteers: VOLUNTEERS }))
      .toThrow('Nom trop long (100 caractères maximum).')
  })
})
