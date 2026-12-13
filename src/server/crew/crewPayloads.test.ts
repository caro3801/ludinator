import { describe, it, expect } from 'vitest'
import { validateCrewPayload } from './crewPayloads'
import { BadRequestError } from '../BadRequestError'

function rejects(action: string, payload: unknown): void {
  expect(() => validateCrewPayload(action, payload)).toThrow(BadRequestError)
}

describe('validateCrewPayload (account actions)', () => {
  it('accepts well-formed payloads', () => {
    expect(() => validateCrewPayload('LinkAccount', { accountId: 'kc-1', accountName: 'Léa', volunteerId: 'v1' })).not.toThrow()
    expect(() => validateCrewPayload('LinkAccount', { accountId: 'kc-1', accountName: 'Léa' })).not.toThrow()
    expect(() => validateCrewPayload('LinkAccount', { accountId: 'kc-1', accountName: '' })).not.toThrow()
    expect(() => validateCrewPayload('UnlinkAccount', { accountId: 'kc-1' })).not.toThrow()
  })

  it('rejects non-object payloads', () => {
    for (const payload of [null, undefined, 'x', 42, []]) {
      rejects('LinkAccount', payload)
      rejects('UnlinkAccount', payload)
    }
  })

  it('accountId must be a non-empty string', () => {
    for (const accountId of [undefined, 42, {}, '']) {
      rejects('LinkAccount', { accountId, accountName: 'Léa' })
      rejects('UnlinkAccount', { accountId })
    }
  })

  it('accountName must be a string', () => {
    for (const accountName of [undefined, null, 42, {}]) rejects('LinkAccount', { accountId: 'kc-1', accountName })
  })

  it('volunteerId, when present, must be a string', () => {
    for (const volunteerId of [null, 42, {}]) rejects('LinkAccount', { accountId: 'kc-1', accountName: 'Léa', volunteerId })
  })

  it('SetVolunteerPresence: accepts the three kinds', () => {
    for (const presence of [{ kind: 'absent' }, { kind: 'allDay' }, { kind: 'range', from: '14:00', to: '17:00' }]) {
      expect(() => validateCrewPayload('SetVolunteerPresence', { volunteerId: 'v1', day: 'samedi', presence })).not.toThrow()
    }
  })

  it('SetVolunteerPresence: rejects malformed payloads', () => {
    const ok = { volunteerId: 'v1', day: 'samedi', presence: { kind: 'absent' } }
    for (const payload of [null, undefined, 'x', 42, []]) rejects('SetVolunteerPresence', payload)
    for (const volunteerId of [undefined, 42, '']) rejects('SetVolunteerPresence', { ...ok, volunteerId })
    for (const day of [undefined, 42, '']) rejects('SetVolunteerPresence', { ...ok, day })
    for (const presence of [undefined, null, 'absent', [], {}, { kind: 'maybe' }, { kind: 'range' }, { kind: 'range', from: '14:00' }, { kind: 'range', from: 9, to: 10 }]) {
      rejects('SetVolunteerPresence', { ...ok, presence })
    }
  })

  it('UpdatePostLocation: requires postId and a string location', () => {
    expect(() => validateCrewPayload('UpdatePostLocation', { postId: 'p1', location: '' })).not.toThrow()
    for (const payload of [null, 'x', []]) rejects('UpdatePostLocation', payload)
    for (const postId of [undefined, 42, '']) rejects('UpdatePostLocation', { postId, location: 'x' })
    for (const location of [undefined, 42, null]) rejects('UpdatePostLocation', { postId: 'p1', location })
  })

  it('UpdatePostMinVolunteers: requires postId and a number', () => {
    expect(() => validateCrewPayload('UpdatePostMinVolunteers', { postId: 'p1', minVolunteers: 3 })).not.toThrow()
    for (const payload of [null, 'x', []]) rejects('UpdatePostMinVolunteers', payload)
    for (const postId of [undefined, 42, '']) rejects('UpdatePostMinVolunteers', { postId, minVolunteers: 3 })
    for (const minVolunteers of [undefined, '3', null]) rejects('UpdatePostMinVolunteers', { postId: 'p1', minVolunteers })
  })

  it('leaves the other crew actions alone', () => {
    expect(() => validateCrewPayload('CreateVolunteer', null)).not.toThrow()
  })
})

describe('validateCrewPayload (SetEditionDays)', () => {
  it('accepts an array of strings, possibly empty', () => {
    expect(() => validateCrewPayload('SetEditionDays', { dates: [] })).not.toThrow()
    expect(() => validateCrewPayload('SetEditionDays', { dates: ['2026-07-04'] })).not.toThrow()
  })
  it('rejects malformed payloads', () => {
    for (const payload of [null, 'x', []]) rejects('SetEditionDays', payload)
    for (const dates of [undefined, 'x', 42, [1], ['a', null]]) rejects('SetEditionDays', { dates })
  })

  it('TakeSlot and LeaveSlot require a non-empty slotId', () => {
    for (const action of ['TakeSlot', 'LeaveSlot']) {
      expect(() => validateCrewPayload(action, { slotId: 's1' })).not.toThrow()
      expect(() => validateCrewPayload(action, { slotId: '' })).toThrow(BadRequestError)
      expect(() => validateCrewPayload(action, {})).toThrow(BadRequestError)
      expect(() => validateCrewPayload(action, null)).toThrow(BadRequestError)
    }
  })

  it('MoveToSlot requires non-empty fromSlotId and toSlotId', () => {
    expect(() => validateCrewPayload('MoveToSlot', { fromSlotId: 'a', toSlotId: 'b' })).not.toThrow()
    for (const payload of [{ fromSlotId: '', toSlotId: 'b' }, { fromSlotId: 'a' }, { toSlotId: 'b' }, null])
      expect(() => validateCrewPayload('MoveToSlot', payload)).toThrow(BadRequestError)
  })
})
