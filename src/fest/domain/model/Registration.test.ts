import { describe, it, expect } from 'vitest'
import { Registration } from './Registration'

describe('Registration', () => {
  it('creates a registration with the id chosen by the client and a name', () => {
    const r = Registration.create('r-1', 's-1', 'Alice')
    expect(r.id).toBe('r-1')
    expect(r.slotId).toBe('s-1')
    expect(r.personName).toBe('Alice')
    expect(r.promotedAt).toBeNull()
  })

  it('refuses an empty registration id', () => {
    expect(() => Registration.create('', 's-1', 'Alice')).toThrow()
    expect(() => Registration.create('  ', 's-1', 'Alice')).toThrow()
  })

  it('trims the name', () => {
    expect(Registration.create('r-1', 's-1', '  Bob  ').personName).toBe('Bob')
  })

  it('rejects an empty name', () => {
    expect(() => Registration.create('r-1', 's-1', '')).toThrow()
    expect(() => Registration.create('r-1', 's-1', '   ')).toThrow()
  })

  it('accepts up to 100 characters once trimmed, refuses more', () => {
    const hundred = 'x'.repeat(100)
    expect(Registration.create('r-1', 's-1', `  ${hundred}  `).personName).toBe(hundred)
    expect(() => Registration.create('r-1', 's-1', hundred + 'x')).toThrow('Registration name cannot exceed 100 characters')
    expect(() => Registration.create('r-1', 's-1', 'Alice').updateName(hundred + 'x')).toThrow('Registration name cannot exceed 100 characters')
  })

  it('updateName changes the name', () => {
    const r = Registration.create('r-1', 's-1', 'Alice')
    r.updateName('Alice M.')
    expect(r.personName).toBe('Alice M.')
  })

  it('updateName rejects an empty name', () => {
    const r = Registration.create('r-1', 's-1', 'Alice')
    expect(() => r.updateName('')).toThrow()
  })

  it('is not waitlisted by default', () => {
    expect(Registration.create('r-1', 's-1', 'Alice').waitlisted).toBe(false)
  })

  it('can be created as waitlisted', () => {
    expect(Registration.create('r-1', 's-1', 'Alice', { waitlisted: true }).waitlisted).toBe(true)
  })

  it('promote makes a waitlisted registration registered, with the time', () => {
    const r = Registration.create('r-1', 's-1', 'Alice', { waitlisted: true })
    r.promote('2026-07-04T13:10:00.000Z')
    expect(r.waitlisted).toBe(false)
    expect(r.promotedAt).toBe('2026-07-04T13:10:00.000Z')
  })

  it('never serialises the name', () => {
    const r = Registration.create('r-1', 's-1', 'Léa', { waitlisted: true })
    expect(r.toJSON()).toEqual({ id: 'r-1', slotId: 's-1', waitlisted: true, promotedAt: null })
    expect(JSON.stringify(r.toJSON())).not.toContain('Léa')
  })

  it('round-trips the waitlisted flag and the promotion time', () => {
    const r = Registration.create('r-1', 's-1', 'Alice', { waitlisted: true })
    r.promote('2026-07-04T13:10:00.000Z')
    const r2 = Registration.fromJSON(r.toJSON())
    expect(r2.id).toBe('r-1')
    expect(r2.waitlisted).toBe(false)
    expect(r2.promotedAt).toBe('2026-07-04T13:10:00.000Z')
  })

  it('reads an old snapshot (personName, no promotedAt) without failing', () => {
    const r = Registration.fromJSON({ id: 'r-1', slotId: 's-1', personName: 'Léa', waitlisted: false } as never)
    expect(r.promotedAt).toBeNull()
    expect(r.toJSON()).toEqual({ id: 'r-1', slotId: 's-1', waitlisted: false, promotedAt: null })
  })
})
