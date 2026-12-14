import { describe, expect, it } from 'vitest'
import { toFestView } from './FestView'

describe('toFestView: entries', () => {
  it('reads the projected entries', () => {
    const view = toFestView({ activities: [], entries: [{ id: 'e-1', adults: 2, children: 1, recordedAt: 42 }] })
    expect(view.entries).toEqual([{ id: 'e-1', adults: 2, children: 1, recordedAt: 42 }])
  })

  it('defaults to no entry, and drops the old entry log of states projected before', () => {
    expect(toFestView(undefined).entries).toEqual([])
    const view = toFestView({ activities: [], entryLog: { subCounters: [] } })
    expect(view.entries).toEqual([])
    expect(view).not.toHaveProperty('entryLog')
  })

  it('completes malformed entries', () => {
    const view = toFestView({ entries: [{ id: 'e-1' }, null] })
    expect(view.entries).toEqual([{ id: 'e-1', adults: 0, children: 0, recordedAt: 0 }])
  })
})
