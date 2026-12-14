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

  describe('entry counter', () => {
    const ENTRY = { entryId: 'e-1', adults: 2, children: 1, recordedAt: 1_783_175_520_000 }

    it('accepts well-formed payloads', () => {
      expect(() => validateFestPayload('RecordEntry', ENTRY)).not.toThrow()
      expect(() => validateFestPayload('RecordEntry', { ...ENTRY, adults: 0, children: 0, recordedAt: 0 })).not.toThrow()
      expect(() => validateFestPayload('CorrectEntry', { entryId: 'e-1', adults: 3, children: 0 })).not.toThrow()
      expect(() => validateFestPayload('DeleteEntry', { entryId: 'e-1' })).not.toThrow()
    })

    it('entryId is a non-empty string', () => {
      for (const entryId of [undefined, '', '  ', 7, null]) {
        rejects('RecordEntry', { ...ENTRY, entryId })
        rejects('CorrectEntry', { entryId, adults: 1, children: 0 })
        rejects('DeleteEntry', { entryId })
      }
    })

    it('counts and click time are integers >= 0', () => {
      for (const bad of [-1, 1.5, Number.NaN, Infinity, '2', null, undefined]) {
        for (const field of ['adults', 'children', 'recordedAt']) rejects('RecordEntry', { ...ENTRY, [field]: bad })
        for (const field of ['adults', 'children']) rejects('CorrectEntry', { entryId: 'e-1', adults: 1, children: 0, [field]: bad })
      }
    })
  })

  it('admin-only actions are left to the domain', () => {
    expect(() => validateFestPayload('CreateActivity', { name: 'Quiz' })).not.toThrow()
  })
})

describe('validateFestPayload (admin slot and location edits)', () => {
  const SLOT = { activityId: 'a', slotId: 's', day: 'samedi', startTime: '10:00', endTime: '11:00', min: null, max: 3 }

  it('accepts well-formed payloads', () => {
    expect(() => validateFestPayload('UpdateSlotInActivity', SLOT)).not.toThrow()
    expect(() => validateFestPayload('UpdateActivityLocation', { activityId: 'a', location: null })).not.toThrow()
    expect(() => validateFestPayload('RemoveSlotFromActivity', { activityId: 'a', slotId: 's', registrationIds: ['r'] })).not.toThrow()
    expect(() => validateFestPayload('DeleteActivity', { activityId: 'a', registrationIds: [] })).not.toThrow()
  })

  it('rejects wrong types', () => {
    rejects('UpdateSlotInActivity', { ...SLOT, max: '3' })
    rejects('UpdateSlotInActivity', { ...SLOT, min: undefined })
    rejects('UpdateSlotInActivity', { ...SLOT, day: 4 })
    rejects('UpdateActivityLocation', { activityId: 'a', location: 4 })
    rejects('RemoveSlotFromActivity', { activityId: 'a' })
    rejects('RemoveSlotFromActivity', { activityId: 'a', slotId: 's' })
    rejects('RemoveSlotFromActivity', { activityId: 'a', slotId: 's', registrationIds: [4] })
    rejects('DeleteActivity', { activityId: 'a' })
    rejects('DeleteActivity', { activityId: 'a', registrationIds: 'r' })
  })
})
