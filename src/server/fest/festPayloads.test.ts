import { describe, it, expect } from 'vitest'
import { validateFestPayload, MAX_PERSON_NAME_LENGTH } from './festPayloads'
import { BadRequestError } from '../BadRequestError'

const REG = { activityId: 'a', slotId: 's', registrationId: 'r', personName: 'Alice' }
const COUNTS = { subCounterId: 'sc', adults: 2, children: 0, families: 1 }

function rejects(action: string, payload: unknown): void {
  expect(() => validateFestPayload(action, payload)).toThrow(BadRequestError)
}

describe('validateFestPayload (actions staff can run)', () => {
  it('accepts well-formed payloads', () => {
    expect(() => validateFestPayload('RegisterToActivity', REG)).not.toThrow()
    expect(() => validateFestPayload('UpdateRegistration', { ...REG, registrationId: 'r' })).not.toThrow()
    expect(() => validateFestPayload('CancelRegistration', { activityId: 'a', slotId: 's', registrationId: 'r' })).not.toThrow()
    expect(() => validateFestPayload('RecordSubCounterEntries', COUNTS)).not.toThrow()
    expect(() => validateFestPayload('UpdateSubCounterBatch', { ...COUNTS, batchId: 'b' })).not.toThrow()
    expect(() => validateFestPayload('DeleteSubCounterBatch', { subCounterId: 'sc', batchId: 'b' })).not.toThrow()
    expect(() => validateFestPayload('RegisterToActivity', { ...REG, personName: 'x'.repeat(MAX_PERSON_NAME_LENGTH) })).not.toThrow()
  })

  it('RegisterToActivity needs a non-empty registrationId chosen by the client', () => {
    const { registrationId: _omitted, ...withoutId } = REG
    rejects('RegisterToActivity', withoutId)
    rejects('RegisterToActivity', { ...REG, registrationId: '' })
    rejects('RegisterToActivity', { ...REG, registrationId: 42 })
  })

  it('the error message is the wire code bad-request', () => {
    expect(() => validateFestPayload('RegisterToActivity', null)).toThrow('bad-request')
  })

  it('rejects non-object payloads', () => {
    for (const payload of [null, undefined, 'x', 42, []]) rejects('RegisterToActivity', payload)
  })

  it('personName must be a non-empty string of at most 100 characters', () => {
    expect(MAX_PERSON_NAME_LENGTH).toBe(100)
    for (const personName of [undefined, 42, {}, '', '   ', 'x'.repeat(101)]) {
      rejects('RegisterToActivity', { ...REG, personName })
      rejects('UpdateRegistration', { ...REG, registrationId: 'r', personName })
    }
  })

  it('trims before checking the length: 1 to 100 characters once trimmed', () => {
    const hundred = 'x'.repeat(MAX_PERSON_NAME_LENGTH)
    expect(() => validateFestPayload('RegisterToActivity', { ...REG, personName: `  ${hundred}  ` })).not.toThrow()
    rejects('RegisterToActivity', { ...REG, personName: ` ${hundred}x ` })
  })

  it('ids must be strings', () => {
    rejects('RegisterToActivity', { ...REG, activityId: 1 })
    rejects('RegisterToActivity', { ...REG, slotId: null })
    rejects('CancelRegistration', { activityId: 'a', slotId: 's', registrationId: {} })
    rejects('UpdateRegistration', { ...REG, registrationId: undefined })
    rejects('RecordSubCounterEntries', { ...COUNTS, subCounterId: 3 })
    rejects('UpdateSubCounterBatch', { ...COUNTS, batchId: [] })
    rejects('DeleteSubCounterBatch', { subCounterId: 'sc', batchId: 7 })
  })

  it('counts must be finite non-negative integers', () => {
    for (const bad of [-1, 1.5, Number.NaN, Infinity, '2', null, undefined, '<img src=x onerror=alert(1)>']) {
      for (const field of ['adults', 'children', 'families']) {
        rejects('RecordSubCounterEntries', { ...COUNTS, [field]: bad })
        rejects('UpdateSubCounterBatch', { ...COUNTS, batchId: 'b', [field]: bad })
      }
    }
  })

  it('admin-only actions are left to the domain', () => {
    expect(() => validateFestPayload('CreateActivity', { name: 'Quiz' })).not.toThrow()
  })
})
