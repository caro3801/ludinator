import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { canExecute, PERMISSIONS } from './permissions'
import { CREW_ACTIONS } from '../../crew/CrewCommandHandler'
import { FEST_ACTIONS } from '../../fest/FestCommandHandler'

describe('canExecute', () => {
  it('applies the matrix', () => {
    expect(canExecute('staff', 'fest', 'RegisterToActivity')).toBe(true)
    expect(canExecute('staff', 'fest', 'CreateActivity')).toBe(false)
    expect(canExecute('staff', 'fest', 'ErasePersonNames')).toBe(false)
    expect(canExecute('staff', 'fest', 'UpdateSlotInActivity')).toBe(false)
    expect(canExecute('admin', 'fest', 'UpdateSlotInActivity')).toBe(true)
    expect(canExecute('admin', 'fest', 'ErasePersonNames')).toBe(true)
    expect(canExecute('staff', 'crew', 'AssignVolunteer')).toBe(false)
    expect(canExecute('staff', 'admin', 'ResetModule')).toBe(false)
    expect(canExecute('admin', 'admin', 'ResetModule')).toBe(true)
  })
  it('account links are admin only', () => {
    expect(canExecute('staff', 'crew', 'LinkAccount')).toBe(false)
    expect(canExecute('admin', 'crew', 'LinkAccount')).toBe(true)
    expect(canExecute('staff', 'crew', 'UnlinkAccount')).toBe(false)
    expect(canExecute('admin', 'crew', 'UnlinkAccount')).toBe(true)
  })
  it('staff can take, leave and move slots and set presence (the handler checks ownership)', () => {
    for (const action of ['TakeSlot', 'LeaveSlot', 'MoveToSlot', 'SetVolunteerPresence']) {
      expect(canExecute('staff', 'crew', action)).toBe(true)
      expect(canExecute('admin', 'crew', action)).toBe(true)
    }
    expect(canExecute('staff', 'crew', 'AssignVolunteer')).toBe(false)
  })
  it('post location and minimum are admin only', () => {
    for (const action of ['UpdatePostLocation', 'UpdatePostMinVolunteers']) {
      expect(canExecute('staff', 'crew', action)).toBe(false)
      expect(canExecute('admin', 'crew', action)).toBe(true)
    }
  })
  it('edition days are admin only', () => {
    expect(canExecute('staff', 'crew', 'SetEditionDays')).toBe(false)
    expect(canExecute('admin', 'crew', 'SetEditionDays')).toBe(true)
  })
  it('the entry counter is open to staff and admin', () => {
    for (const action of ['RecordEntry', 'CorrectEntry', 'DeleteEntry']) {
      expect(canExecute('staff', 'fest', action)).toBe(true)
      expect(canExecute('admin', 'fest', action)).toBe(true)
    }
  })
  it('the old sub-counter actions are gone: denied by default', () => {
    for (const action of ['AddSubCounter', 'RemoveSubCounter', 'RecordSubCounterEntries', 'UpdateSubCounterBatch', 'DeleteSubCounterBatch']) {
      expect(canExecute('admin', 'fest', action)).toBe(false)
      expect(canExecute('staff', 'fest', action)).toBe(false)
    }
  })
  it('denies unknown actions and prototype keys', () => {
    expect(canExecute('admin', 'crew', 'Inconnue')).toBe(false)
    expect(canExecute('admin', 'constructor', 'toString')).toBe(false)
    expect(canExecute('admin', 'crew', 'constructor')).toBe(false)
    expect(canExecute('admin', '__proto__', 'x')).toBe(false)
  })
})

describe('PERMISSIONS coverage', () => {
  const caseLabels = (file: string) =>
    [...readFileSync(new URL(file, import.meta.url), 'utf8').matchAll(/case '(\w+)'/g)].map((m) => m[1])

  it('lists every crew action of the handler', () => {
    expect(caseLabels('../../crew/CrewCommandHandler.ts').sort()).toEqual([...CREW_ACTIONS].sort())
    for (const a of CREW_ACTIONS) expect(Object.hasOwn(PERMISSIONS.crew, a), a).toBe(true)
  })
  it('lists every fest action of the handler', () => {
    expect(caseLabels('../../fest/FestCommandHandler.ts').sort()).toEqual([...FEST_ACTIONS].sort())
    for (const a of FEST_ACTIONS) expect(Object.hasOwn(PERMISSIONS.fest, a), a).toBe(true)
  })
  it('has no stale permission entries', () => {
    expect(Object.keys(PERMISSIONS.crew).sort()).toEqual([...CREW_ACTIONS].sort())
    expect(Object.keys(PERMISSIONS.fest).sort()).toEqual([...FEST_ACTIONS].sort())
  })
})
