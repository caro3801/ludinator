import { describe, expect, it } from 'vitest'
import { attendanceCsv } from './attendanceCsv'
import { attendanceView } from './attendanceView'
import { fixtureAttendance, fixtureEditionDays } from './fixtureAttendance'

const BOM = '﻿'
const HEADER = 'date;heure;adultes;enfants;total'

describe('attendanceCsv', () => {
  it('writes a BOM, the header and one CRLF line per hour, sorted by date then hour, empty hours at 0', () => {
    const csv = attendanceCsv(attendanceView(fixtureAttendance, fixtureEditionDays))
    expect(csv).toBe(BOM + [
      HEADER,
      '2026-07-02;10:00;1;0;1',
      '2026-07-04;14:00;4;1;5',
      '2026-07-04;15:00;0;0;0',
      '2026-07-04;16:00;0;1;1',
      '2026-07-05;00:00;1;0;1',
    ].map(line => `${line}\r\n`).join(''))
  })

  it('writes only the BOM and the header without entries', () => {
    expect(attendanceCsv([])).toBe(`${BOM}${HEADER}\r\n`)
  })
})
