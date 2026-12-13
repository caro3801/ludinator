import { describe, it, expect } from 'vitest'
import { fixtureMySlots } from './fixtureMySlots'
import { myVolunteerId, mySlots } from './mySlots'
import type { CrewView } from '../planning/CrewView'

const at = (s: string) => new Date(s)

describe('myVolunteerId', () => {
  it('follows the account link', () => {
    expect(myVolunteerId(fixtureMySlots, 'u-lea')).toBe('lea')
    expect(myVolunteerId(fixtureMySlots, 'u-nobody')).toBeNull()
  })
})

describe('mySlots', () => {
  it('groups by festival day, ordered by start time, with colleagues sorted by name', () => {
    const { days } = mySlots(fixtureMySlots, 'lea', at('2026-07-04T17:40'))
    expect(days.map((d) => [d.day, d.date])).toEqual([['samedi', '2026-07-04'], ['dimanche', '2026-07-05']])
    expect(days[0].rows.map((r) => r.postName)).toEqual(['Accueil', 'Bar'])
    const bar = days[0].rows[1]
    expect(bar).toMatchObject({ slotId: 'bar-sam', postId: 'bar', location: 'Grande tente', startTime: '18:00', endTime: '20:00', colleagues: ['Inès', 'Tom'], past: false })
    expect(days[0].rows[0]).toMatchObject({ colleagues: [], past: true })
  })

  it('next = upcoming slot with a relative label', () => {
    const { next } = mySlots(fixtureMySlots, 'lea', at('2026-07-04T17:40'))
    expect(next?.row.slotId).toBe('bar-sam')
    expect(next?.label).toBe('Dans 20 min')
  })
  it('next = the slot in progress', () => {
    expect(mySlots(fixtureMySlots, 'lea', at('2026-07-04T18:30')).next?.label).toBe("En cours · jusqu'à 20:00")
    const early = mySlots(fixtureMySlots, 'lea', at('2026-07-04T15:45')).next
    expect(early?.row.slotId).toBe('accueil-sam')
    expect(early?.label).toBe("En cours · jusqu'à 16:00")
  })
  it('next across days, then nothing', () => {
    const n = mySlots(fixtureMySlots, 'lea', at('2026-07-04T21:00')).next
    expect(n?.row.slotId).toBe('bar-dim')
    expect(n?.label).toBe('Demain 12:00')
    expect(mySlots(fixtureMySlots, 'lea', at('2026-07-05T15:00')).next).toBeNull()
  })
  it('shows the current window when the admin changed the slot', () => {
    const view: CrewView = structuredClone(fixtureMySlots)
    view.posts[1].slots[0].window = { day: 'samedi', startTime: '19:00', endTime: '21:00' }
    const row = mySlots(view, 'lea', at('2026-07-04T10:00')).days[0].rows[1]
    expect([row.startTime, row.endTime]).toEqual(['19:00', '21:00'])
  })
  it('no festival day configured: grouped by day name, no date, nothing past, no label', () => {
    const view: CrewView = { ...fixtureMySlots, editionDays: [] }
    const { days, next } = mySlots(view, 'lea', at('2026-07-04T23:00'))
    expect(days.map((d) => [d.day, d.date])).toEqual([['samedi', null], ['dimanche', null]])
    expect(days.flatMap((d) => d.rows).some((r) => r.past)).toBe(false)
    expect(next?.row.slotId).toBe('accueil-sam')
    expect(next?.label).toBeNull()
  })
  it("only the volunteer's own slots (Tom: 1 row)", () => {
    expect(mySlots(fixtureMySlots, 'tom', at('2026-07-04T10:00')).days.flatMap((d) => d.rows).map((r) => r.slotId)).toEqual(['bar-sam'])
  })
  it('nothing assigned → no next slot and no day', () => {
    expect(mySlots(fixtureMySlots, 'nobody', at('2026-07-04T10:00'))).toEqual({ next: null, days: [] })
  })
})
