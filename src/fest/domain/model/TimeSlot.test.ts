import { describe, it, expect } from 'vitest'
import { TimeSlot } from './TimeSlot'
import { TimeWindow } from './TimeWindow'

const AT = '2026-07-04T13:10:00.000Z'

describe('TimeSlot', () => {
  const window = new TimeWindow('samedi', '10:00', '12:00')

  describe('addRegistration', () => {
    it('adds a registration with the given id and returns it', () => {
      const slot = TimeSlot.create('act-1', window)
      const reg = slot.addRegistration('r-1', 'Alice')
      expect(reg.id).toBe('r-1')
      expect(reg.personName).toBe('Alice')
      expect(slot.registrations).toHaveLength(1)
    })

    it('rejects an empty name', () => {
      const slot = TimeSlot.create('act-1', window)
      expect(() => slot.addRegistration('r-1', '')).toThrow()
    })

    it('refuses a registration id already known', () => {
      const slot = TimeSlot.create('act-1', window)
      slot.addRegistration('r-1', 'Alice')
      expect(() => slot.addRegistration('r-1', 'Bob')).toThrow('Registration already exists')
      expect(slot.registrations).toHaveLength(1)
    })

    it('registration is not waitlisted when under capacity', () => {
      const slot = TimeSlot.create('act-1', window, { max: 2 })
      expect(slot.addRegistration('r-1', 'Alice').waitlisted).toBe(false)
    })

    it('registration is waitlisted when at or over maxParticipants', () => {
      const slot = TimeSlot.create('act-1', window, { max: 1 })
      slot.addRegistration('r-1', 'Alice')
      expect(slot.addRegistration('r-2', 'Bob').waitlisted).toBe(true)
    })

    it('registration is never waitlisted when maxParticipants is null', () => {
      const slot = TimeSlot.create('act-1', window)
      for (let i = 0; i < 30; i++) slot.addRegistration(`r-${i}`, `P${i}`)
      expect(slot.registrations.every(r => !r.waitlisted)).toBe(true)
    })
  })

  describe('updateRegistration', () => {
    it('updates the person name', () => {
      const slot = TimeSlot.create('act-1', window)
      slot.addRegistration('r-1', 'Alice')
      slot.updateRegistration('r-1', 'Alice M.')
      expect(slot.registrations[0].personName).toBe('Alice M.')
    })

    it('throws when registration is not found', () => {
      const slot = TimeSlot.create('act-1', window)
      expect(() => slot.updateRegistration('nope', 'Alice')).toThrow()
    })
  })

  describe('removeRegistration and automatic promotion', () => {
    const fullSlot = (): TimeSlot => {
      const slot = TimeSlot.create('act-1', window, { max: 2 })
      slot.addRegistration('lea', 'Léa')
      slot.addRegistration('tom', 'Tom')
      slot.addRegistration('ines', 'Inès')
      slot.addRegistration('noe', 'Noé')
      return slot
    }

    it('removes a registration by id', () => {
      const slot = TimeSlot.create('act-1', window)
      slot.addRegistration('r-1', 'Alice')
      slot.removeRegistration('r-1', AT)
      expect(slot.registrations).toHaveLength(0)
    })

    it('throws when the registration is not in this slot', () => {
      const slot = TimeSlot.create('act-1', window)
      slot.addRegistration('r-1', 'Alice')
      expect(() => slot.removeRegistration('nope', AT)).toThrow('Registration not found')
      expect(slot.registrations.map(r => r.id)).toEqual(['r-1'])
    })

    it('max 2: Léa and Tom registered, Inès then Noé waitlisted', () => {
      const slot = fullSlot()
      expect(slot.registrations.map(r => [r.id, r.waitlisted])).toEqual([['lea', false], ['tom', false], ['ines', true], ['noe', true]])
      expect(slot.registeredCount).toBe(2)
    })

    it('a registered person leaves: the first waitlisted person is promoted, with the time', () => {
      const slot = fullSlot()
      slot.removeRegistration('tom', AT)
      const ines = slot.registrations.find(r => r.id === 'ines')!
      const noe = slot.registrations.find(r => r.id === 'noe')!
      expect(ines.waitlisted).toBe(false)
      expect(ines.promotedAt).toBe(AT)
      expect(noe.waitlisted).toBe(true)
      expect(noe.promotedAt).toBeNull()
      expect(slot.registeredCount).toBe(2)
    })

    it('a waitlisted person leaves: nobody is promoted', () => {
      const slot = fullSlot()
      slot.removeRegistration('ines', AT)
      const noe = slot.registrations.find(r => r.id === 'noe')!
      expect(noe.waitlisted).toBe(true)
      expect(noe.promotedAt).toBeNull()
      expect(slot.registeredCount).toBe(2)
    })

    it('registering again after a promotion lands at the end of the waitlist', () => {
      const slot = fullSlot()
      slot.removeRegistration('tom', AT)
      const tomAgain = slot.addRegistration('tom-2', 'Tom')
      expect(tomAgain.waitlisted).toBe(true)
      expect(slot.registrations.filter(r => r.waitlisted).map(r => r.id)).toEqual(['noe', 'tom-2'])
      expect(slot.registrations.find(r => r.id === 'ines')!.waitlisted).toBe(false)
    })
  })

  describe('registeredCount', () => {
    it('counts only the registrations not waitlisted', () => {
      const slot = TimeSlot.create('act-1', window, { max: 1 })
      slot.addRegistration('r-1', 'Alice')
      slot.addRegistration('r-2', 'Bob')
      expect(slot.registeredCount).toBe(1)
      expect(slot.registrationCount).toBe(2)
    })
  })

  describe('isOverCapacity', () => {
    it('is true when any registration is waitlisted', () => {
      const slot = TimeSlot.create('act-1', window, { max: 1 })
      slot.addRegistration('r-1', 'Alice')
      slot.addRegistration('r-2', 'Bob')
      expect(slot.isOverCapacity).toBe(true)
    })

    it('is false when maxParticipants is null', () => {
      const slot = TimeSlot.create('act-1', window)
      slot.addRegistration('r-1', 'Alice')
      expect(slot.isOverCapacity).toBe(false)
    })
  })

  describe('isUnderstaffed', () => {
    it('is true when registeredCount < minParticipants', () => {
      const slot = TimeSlot.create('act-1', window, { min: 5 })
      slot.addRegistration('r-1', 'Alice')
      expect(slot.isUnderstaffed).toBe(true)
    })

    it('is false when minParticipants is null', () => {
      expect(TimeSlot.create('act-1', window).isUnderstaffed).toBe(false)
    })
  })

  it('serialises registrations without names and reads them back', () => {
    const slot = TimeSlot.create('act-1', window, { max: 1 })
    slot.addRegistration('r-1', 'Léa')
    slot.addRegistration('r-2', 'Tom')
    expect(JSON.stringify(slot.toJSON())).not.toContain('Léa')
    const slot2 = TimeSlot.fromJSON(slot.toJSON())
    expect(slot2.registrations.map(r => [r.id, r.slotId, r.waitlisted])).toEqual([['r-1', slot.id, false], ['r-2', slot.id, true]])
  })

  it('reads projected registrations, which carry no slotId', () => {
    const slot = TimeSlot.fromJSON({
      id: 's-1', activityId: 'a-1', window: { day: 'samedi', startTime: '10:00', endTime: '12:00' },
      minParticipants: null, maxParticipants: 1,
      registrations: [{ id: 'r-1', waitlisted: false, rank: null, promotedAt: null, personName: 'Léa' }],
    })
    expect(slot.registrations[0].slotId).toBe('s-1')
    expect(slot.toJSON().registrations).toEqual([{ id: 'r-1', slotId: 's-1', waitlisted: false, promotedAt: null }])
  })
})
