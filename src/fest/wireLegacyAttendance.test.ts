// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { wireLegacyAttendance } from './wireLegacyAttendance'

describe('wireLegacyAttendance', () => {
  it('presents the entries to the legacy chart as its old batches: timestamp = recordedAt', () => {
    const chart = Object.assign(document.createElement('div'), { refresh: vi.fn() })
    const refresh = wireLegacyAttendance({ chart })
    refresh([
      { id: 'e-1', adults: 2, children: 1, recordedAt: 1_000 },
      { id: 'e-2', adults: 1, children: 0, recordedAt: 2_000 },
    ])
    expect(chart.refresh).toHaveBeenCalledWith({
      allBatches: [
        { timestamp: 1_000, adults: 2, children: 1 },
        { timestamp: 2_000, adults: 1, children: 0 },
      ],
    })
  })

  it('no entry: an empty chart', () => {
    const chart = Object.assign(document.createElement('div'), { refresh: vi.fn() })
    wireLegacyAttendance({ chart })([])
    expect(chart.refresh).toHaveBeenCalledWith({ allBatches: [] })
  })
})
