import { describe, expect, it } from 'vitest'
import { entriesView, type QueuedEntryCommand } from './entriesView'
import { at, fixtureEntries } from './fixtureEntries'

const NONE: ReadonlySet<string> = new Set()
const record = (entryId: string, adults: number, children: number, recordedAt: number): QueuedEntryCommand =>
  ({ module: 'fest', action: 'RecordEntry', payload: { entryId, adults, children, recordedAt } })
const correct = (entryId: string, adults: number, children: number): QueuedEntryCommand =>
  ({ module: 'fest', action: 'CorrectEntry', payload: { entryId, adults, children } })
const remove = (entryId: string): QueuedEntryCommand => ({ module: 'fest', action: 'DeleteEntry', payload: { entryId } })

describe('entriesView', () => {
  it('sums the projected entries', () => {
    const view = entriesView(fixtureEntries, [], NONE)
    expect(view).toMatchObject({ total: 14, adults: 8, children: 6 })
  })

  it('lists the 3 latest entries, most recent first, with local time and French label', () => {
    expect(entriesView(fixtureEntries, [], NONE).latest).toEqual([
      { id: 'e-5', time: '14:32', label: '2 adultes, 1 enfant', adults: 2, children: 1, queued: false },
      { id: 'e-4', time: '14:20', label: '3 adultes', adults: 3, children: 0, queued: false },
      { id: 'e-3', time: '13:15', label: '2 adultes, 2 enfants', adults: 2, children: 2, queued: false },
    ])
  })

  it('labels singulars and children-only groups, and pads the time', () => {
    const view = entriesView(
      [{ id: 'a', adults: 1, children: 0, recordedAt: at(9, 5) }, { id: 'b', adults: 0, children: 3, recordedAt: at(8, 0) }],
      [], NONE)
    expect(view.latest.map(e => `${e.time} · ${e.label}`)).toEqual(['09:05 · 1 adulte', '08:00 · 3 enfants'])
  })

  it('is empty without entries', () => {
    expect(entriesView([], [], NONE)).toEqual({ total: 0, adults: 0, children: 0, latest: [] })
  })

  it('adds a queued RecordEntry to the totals, flagged queued', () => {
    const view = entriesView(fixtureEntries, [record('q-1', 1, 2, at(14, 40))], NONE)
    expect(view).toMatchObject({ total: 17, adults: 9, children: 8 })
    expect(view.latest[0]).toEqual({ id: 'q-1', time: '14:40', label: '1 adulte, 2 enfants', adults: 1, children: 2, queued: true })
  })

  it('counts an entry both queued and already in the state only once', () => {
    const projected = [...fixtureEntries, { id: 'q-1', adults: 1, children: 2, recordedAt: at(14, 40) }]
    const view = entriesView(projected, [record('q-1', 1, 2, at(14, 40))], NONE)
    expect(view).toMatchObject({ total: 17, adults: 9, children: 8 })
    expect(view.latest[0]).toMatchObject({ id: 'q-1', queued: false })
  })

  it('10 groups entered offline count once before and once after the sync', () => {
    const groups = Array.from({ length: 10 }, (_, i) => ({ id: `off-${i}`, adults: 1, children: 1, recordedAt: at(15, i) }))
    const queue = groups.map(g => record(g.id, g.adults, g.children, g.recordedAt))
    expect(entriesView([], queue, NONE).total).toBe(20)
    expect(entriesView(groups, queue, NONE).total).toBe(20)
    expect(entriesView(groups, [], NONE).total).toBe(20)
  })

  it('removes an entry with a queued DeleteEntry', () => {
    const view = entriesView(fixtureEntries, [remove('e-5')], NONE)
    expect(view).toMatchObject({ total: 11, adults: 6, children: 5 })
    expect(view.latest.map(e => e.id)).toEqual(['e-4', 'e-3', 'e-2'])
  })

  it('replaces the counts with a queued CorrectEntry', () => {
    const view = entriesView(fixtureEntries, [correct('e-5', 4, 0)], NONE)
    expect(view).toMatchObject({ total: 15, adults: 10, children: 5 })
    expect(view.latest[0]).toEqual({ id: 'e-5', time: '14:32', label: '4 adultes', adults: 4, children: 0, queued: false })
  })

  it('applies the queue in order: record, correct, then delete', () => {
    const queued = [record('q-1', 1, 0, at(14, 40)), correct('q-1', 2, 2)]
    expect(entriesView([], queued, NONE)).toMatchObject({ total: 4, adults: 2, children: 2 })
    expect(entriesView([], [...queued, remove('q-1')], NONE)).toMatchObject({ total: 0, latest: [] })
  })

  it('removes the ids of pending deletions', () => {
    const view = entriesView(fixtureEntries, [record('q-1', 1, 0, at(14, 40))], new Set(['e-5', 'q-1']))
    expect(view).toMatchObject({ total: 11, adults: 6, children: 5 })
    expect(view.latest.map(e => e.id)).toEqual(['e-4', 'e-3', 'e-2'])
  })

  it('ignores other commands, other modules, unknown ids and malformed payloads', () => {
    const view = entriesView(fixtureEntries, [
      { module: 'fest', action: 'RegisterToActivity', payload: { entryId: 'x' } },
      { module: 'crew', action: 'RecordEntry', payload: { entryId: 'c-1', adults: 5, children: 0, recordedAt: at(16, 0) } },
      correct('unknown', 9, 9),
      remove('unknown'),
      { module: 'fest', action: 'RecordEntry', payload: null },
      { module: 'fest', action: 'RecordEntry', payload: { entryId: 'bad', adults: '2' } },
    ], NONE)
    expect(view).toMatchObject({ total: 14, adults: 8, children: 6 })
  })

  it('does not count a queued RecordEntry of nobody or above 99', () => {
    const view = entriesView(fixtureEntries, [record('q-0', 0, 0, at(14, 40)), record('q-100', 100, 0, at(14, 41))], NONE)
    expect(view).toMatchObject({ total: 14, adults: 8, children: 6 })
    expect(view.latest.map(e => e.id)).toEqual(['e-5', 'e-4', 'e-3'])
  })

  it('does not apply a queued CorrectEntry to nobody or above 99', () => {
    const view = entriesView(fixtureEntries, [correct('e-5', 0, 0), correct('e-4', 0, 100)], NONE)
    expect(view).toMatchObject({ total: 14, adults: 8, children: 6 })
  })

  it('also lists the entry being corrected, after the 3 latest, while it still exists', () => {
    const newer = [...fixtureEntries, { id: 'n-1', adults: 1, children: 0, recordedAt: at(14, 50) }]
    expect(entriesView(newer, [], NONE, 'e-3').latest.map(e => e.id)).toEqual(['n-1', 'e-5', 'e-4', 'e-3'])
    expect(entriesView(newer, [], NONE, 'e-5').latest.map(e => e.id)).toEqual(['n-1', 'e-5', 'e-4'])
    expect(entriesView(newer, [remove('e-3')], NONE, 'e-3').latest.map(e => e.id)).toEqual(['n-1', 'e-5', 'e-4'])
    expect(entriesView(newer, [], new Set(['e-3']), 'e-3').latest.map(e => e.id)).toEqual(['n-1', 'e-5', 'e-4'])
    expect(entriesView(newer, [], NONE, 'gone').latest.map(e => e.id)).toEqual(['n-1', 'e-5', 'e-4'])
  })

  it('leaves its inputs untouched', () => {
    const entries = fixtureEntries.map(e => ({ ...e }))
    entriesView(entries, [correct('e-5', 4, 0), remove('e-1')], NONE)
    expect(entries).toEqual(fixtureEntries)
  })
})
