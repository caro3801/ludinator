import type { AttendanceDay } from './attendanceView'

const BOM = '﻿'
const HEADER = 'date;heure;adultes;enfants;total'
const pad = (n: number): string => String(n).padStart(2, '0')

/** UTF-8 CSV with BOM, `;` separator, CRLF lines: one line per hour (empty hours at 0), sorted by date then hour. */
export function attendanceCsv(days: readonly AttendanceDay[]): string {
  const lines = [...days]
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap(day => day.hours.map(h => `${day.date};${pad(h.hour)}:00;${h.adults};${h.children};${h.total}`))
  return BOM + [HEADER, ...lines].map(line => `${line}\r\n`).join('')
}
