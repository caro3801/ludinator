import { describe, it, expect } from 'vitest'
import { VolunteerName } from './VolunteerName'
import { Volunteer } from './Volunteer'
import { ValidationError } from '../errors/ValidationError'

const TOO_LONG = 'Nom trop long (100 caractères maximum).'

describe('VolunteerName', () => {
  it('trims and collapses inner runs of spaces into one', () => {
    expect(new VolunteerName('  Léa \t  Martin ').value).toBe('Léa Martin')
  })

  it('accepts 100 characters', () => {
    expect(new VolunteerName('a'.repeat(100)).value).toHaveLength(100)
  })

  it('refuses 101 characters with the French message', () => {
    expect(() => new VolunteerName('a'.repeat(101))).toThrow(ValidationError)
    expect(() => new VolunteerName('a'.repeat(101))).toThrow(TOO_LONG)
  })

  it('counts the length after collapsing spaces', () => {
    expect(new VolunteerName(`${'a'.repeat(50)}     ${'b'.repeat(49)}`).value).toHaveLength(100)
  })

  it('still refuses an empty name', () => {
    expect(() => new VolunteerName('   ')).toThrow('Volunteer name must not be empty')
  })
})

describe('VolunteerName.fromJSON (stored names are trusted)', () => {
  it('keeps a stored name exactly as stored, even empty or too long', () => {
    expect(VolunteerName.fromJSON('  Léa \t Martin ').value).toBe('  Léa \t Martin ')
    expect(VolunteerName.fromJSON('').value).toBe('')
    expect(VolunteerName.fromJSON('x'.repeat(150)).value).toBe('x'.repeat(150))
  })

  it('leaves new input validated afterwards', () => {
    VolunteerName.fromJSON('x'.repeat(150))
    expect(() => new VolunteerName('a'.repeat(101))).toThrow(TOO_LONG)
  })

  it('cannot be reached through an extra constructor argument', () => {
    const Ctor = VolunteerName as unknown as new (value: string, ...rest: unknown[]) => VolunteerName
    expect(() => new Ctor('a'.repeat(101), true)).toThrow(TOO_LONG)
    expect(() => new Ctor('a'.repeat(101), Symbol('trusted'))).toThrow(TOO_LONG)
  })
})

describe('Volunteer.fromJSON (stored names are trusted)', () => {
  it('rebuilds a volunteer whose stored name is longer than the limit', () => {
    const long = 'x'.repeat(150)
    expect(Volunteer.fromJSON({ id: 'v1', name: long }).name.value).toBe(long)
  })

  it('a long stored name can be renamed to a valid one', () => {
    const volunteer = Volunteer.fromJSON({ id: 'v1', name: 'x'.repeat(150) })
    volunteer.updateName('Léa')
    expect(volunteer.name.value).toBe('Léa')
  })
})
