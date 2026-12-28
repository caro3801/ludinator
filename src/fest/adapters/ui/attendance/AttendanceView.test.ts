import { afterEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './AttendanceView'
import type { AttendanceView } from './AttendanceView'
import type { EntryView } from '../../../application/programme/FestView'
import { attendanceCsv } from '../../../application/attendance/attendanceCsv'
import { attendanceView } from '../../../application/attendance/attendanceView'
import { fixtureAttendance, fixtureEditionDays, onJuly } from '../../../application/attendance/fixtureAttendance'

function mount({ entries = fixtureAttendance, editionDays = fixtureEditionDays, today = '2026-07-05' }: {
  entries?: readonly EntryView[]
  editionDays?: readonly string[]
  today?: string
} = {}) {
  const view = document.createElement('attendance-view') as AttendanceView
  const download = vi.fn()
  view.downloader = { download }
  view.today = () => today
  view.editionDays = editionDays
  view.view = { activities: [], entries: [...entries] }
  const main = document.createElement('main')
  main.append(view)
  document.body.append(main)
  return { view, download }
}

const chips = (v: AttendanceView) => [...v.querySelectorAll<HTMLButtonElement>('[role="group"][aria-label="Jours"] button.ds-chip')]
const chip = (v: AttendanceView, text: string) => chips(v).find(c => c.textContent?.startsWith(text))!
const pressed = (v: AttendanceView) => chips(v).filter(c => c.getAttribute('aria-pressed') === 'true').map(c => c.textContent)
const cells = (row: Element) => [...row.querySelectorAll('th, td')].map(c => c.textContent)
const bodyRows = (v: AttendanceView) => [...v.querySelectorAll('table tbody tr')].map(cells)
const totalRow = (v: AttendanceView) => cells(v.querySelector('table tfoot tr')!)
const csvButton = (v: AttendanceView) => [...v.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent === 'Télécharger (CSV)')!
const chart = (v: AttendanceView) => v.querySelector('ds-bar-chart') as (HTMLElement & { data: unknown }) | null

afterEach(() => document.body.replaceChildren())

describe('<attendance-view>', () => {
  it('is a section named by its heading: chips, chart, table and download stacked under it', () => {
    const { view } = mount()
    expect(view.classList.contains('ds-section')).toBe(true)
    expect(view.classList.contains('ds-stack')).toBe(false)
    const [heading, stack] = [...view.children]
    expect(view.children).toHaveLength(2)
    expect(heading.tagName).toBe('H2')
    expect(heading.id).not.toBe('')
    expect(view.getAttribute('role')).toBe('region')
    expect(view.getAttribute('aria-labelledby')).toBe(heading.id)
    expect(stack.className).toBe('ds-stack')
    const content = chart(view)!.parentElement!
    expect(content.classList.contains('ds-stack')).toBe(true)
    const actions = csvButton(view).parentElement!
    expect(actions.className).toBe('ds-actions')
    expect([...stack.children]).toEqual([chips(view)[0].parentElement, content, actions])
  })

  it('has the heading « Fréquentation par heure » and one chip per day, festival days first', () => {
    const { view } = mount()
    expect(view.querySelector('h2')?.textContent).toBe('Fréquentation par heure')
    expect(chips(view).map(c => c.textContent)).toEqual(['Sam 4', 'Dim 5', 'Jeu 2 (hors festival)'])
  })

  it('says « (hors festival) » in the chip name only, as visually hidden text after the visible label', () => {
    const { view } = mount()
    const outside = chip(view, 'Jeu 2')
    expect(outside.hasAttribute('aria-label')).toBe(false)
    const hidden = outside.querySelector('.ds-visually-hidden')!
    expect(hidden.textContent).toBe('(hors festival)')
    expect(chip(view, 'Sam 4').querySelector('.ds-visually-hidden')).toBeNull()
  })

  it('marks no day « (hors festival) » while the festival days are unknown, days in date order', () => {
    const { view } = mount({ editionDays: [] })
    expect(chips(view).map(c => c.textContent)).toEqual(['Jeu 2', 'Sam 4', 'Dim 5'])
    view.editionDays = fixtureEditionDays
    expect(chips(view).map(c => c.textContent)).toEqual(['Sam 4', 'Dim 5', 'Jeu 2 (hors festival)'])
  })

  it('opens on the injected today when it has entries, else on the last festival day with entries', () => {
    expect(pressed(mount({ today: '2026-07-04' }).view)).toEqual(['Sam 4'])
    document.body.replaceChildren()
    expect(pressed(mount({ today: '2026-08-01' }).view)).toEqual(['Dim 5'])
  })

  it('shows the chosen day as a stacked chart and a table with exact values and a total row', () => {
    const { view } = mount()
    chip(view, 'Sam 4').click()
    expect(pressed(view)).toEqual(['Sam 4'])
    expect(chip(view, 'Sam 4').parentElement!.classList.contains('ds-chips--joined')).toBe(true)
    expect(chip(view, 'Sam 4').querySelector('ds-icon')).toBeNull()
    expect(chip(view, 'Dim 5').getAttribute('aria-pressed')).toBe('false')
    expect(view.querySelector('table caption')?.textContent).toBe('Entrées par heure, Samedi 4 juillet')
    expect(cells(view.querySelector('table thead tr')!)).toEqual(['Heure', 'Adultes', 'Enfants', 'Total'])
    expect(bodyRows(view)).toEqual([
      ['14 h–15 h', '4', '1', '5'],
      ['15 h–16 h', '0', '0', '0'],
      ['16 h–17 h', '0', '1', '1'],
    ])
    expect(totalRow(view)).toEqual(['Total', '4', '2', '6'])
    const c = chart(view)!
    expect(c.getAttribute('series')).toBe('Adultes|Enfants')
    expect(c.getAttribute('label')).toBe('Samedi 4 juillet')
    expect(c.data).toEqual([
      { label: '14 h', values: [4, 1] },
      { label: '15 h', values: [0, 0] },
      { label: '16 h', values: [0, 1] },
    ])
    expect(c.querySelector('svg')?.getAttribute('aria-label')).toBe('Samedi 4 juillet : pic de 5 entrées à 14 h')
  })

  it('table: column and row headers, numbers aligned, in a focusable scroll wrapper named by the caption', () => {
    const { view } = mount()
    const table = view.querySelector('table')!
    expect(table.classList.contains('ds-table')).toBe(true)
    expect([...table.querySelectorAll('thead th')].every(th => th.getAttribute('scope') === 'col')).toBe(true)
    expect([...table.querySelectorAll('tbody th, tfoot th')].every(th => th.getAttribute('scope') === 'row')).toBe(true)
    expect(table.querySelectorAll('td:not(.ds-table__num)')).toHaveLength(0)
    const scroll = table.parentElement!
    expect(scroll.classList.contains('ds-table-scroll')).toBe(true)
    expect(scroll.getAttribute('tabindex')).toBe('0')
    expect(scroll.getAttribute('aria-labelledby')).toBe(table.querySelector('caption')!.id)
  })

  it('keeps the chosen day and the focus when a new entry arrives, and the row changes', () => {
    const { view } = mount()
    const saturday = chip(view, 'Sam 4')
    saturday.click()
    saturday.focus()
    view.view = { activities: [], entries: [...fixtureAttendance, { id: 'n-1', adults: 3, children: 0, recordedAt: onJuly(4, 15, 20) }] }
    expect(pressed(view)).toEqual(['Sam 4'])
    expect(document.activeElement).toBe(saturday)
    expect(bodyRows(view)[1]).toEqual(['15 h–16 h', '3', '0', '3'])
    expect(totalRow(view)).toEqual(['Total', '7', '2', '9'])
  })

  it('keeps the focus on the chip when a new day appears (chips rebuilt)', () => {
    const { view } = mount()
    chip(view, 'Sam 4').click()
    chip(view, 'Sam 4').focus()
    view.view = { activities: [], entries: [...fixtureAttendance, { id: 'n-2', adults: 1, children: 0, recordedAt: onJuly(6, 10, 0) }] }
    expect(chips(view).map(c => c.textContent)).toEqual(['Sam 4', 'Dim 5', 'Jeu 2 (hors festival)', 'Lun 6 (hors festival)'])
    expect(pressed(view)).toEqual(['Sam 4'])
    expect(document.activeElement).toBe(chip(view, 'Sam 4'))
  })

  it('keeps the chart and the table wrapper across updates (their focus and scroll survive)', () => {
    const { view } = mount()
    const before = { chart: chart(view), scroll: view.querySelector('.ds-table-scroll') }
    view.view = { activities: [], entries: [...fixtureAttendance, { id: 'n-1', adults: 3, children: 0, recordedAt: onJuly(5, 0, 40) }] }
    expect(chart(view)).toBe(before.chart)
    expect(view.querySelector('.ds-table-scroll')).toBe(before.scroll)
  })

  it('« Télécharger (CSV) » hands every day to the downloader, with the exact name, content and type', () => {
    const { view, download } = mount()
    csvButton(view).click()
    expect(download).toHaveBeenCalledWith(
      'frequentation-edition-2026.csv',
      attendanceCsv(attendanceView(fixtureAttendance, fixtureEditionDays)),
      'text/csv;charset=utf-8',
    )
    expect(csvButton(view).classList.contains('ds-button--secondary')).toBe(true)
  })

  it('without entries: only the message, no chip, chart or table, and the CSV button unavailable', () => {
    const { view, download } = mount({ entries: [] })
    expect(view.textContent).toContain("Aucune entrée pour l'instant.")
    expect(chips(view)).toHaveLength(0)
    expect(chart(view)).toBeNull()
    expect(view.querySelector('table')).toBeNull()
    const button = csvButton(view)
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.hasAttribute('disabled')).toBe(false)
    button.click()
    expect(download).not.toHaveBeenCalled()
  })

  it('becomes available with the first entry, and goes back to the message once they are all gone', () => {
    const { view } = mount({ entries: [] })
    view.view = { activities: [], entries: [...fixtureAttendance] }
    expect(csvButton(view).hasAttribute('aria-disabled')).toBe(false)
    expect(view.textContent).not.toContain("Aucune entrée pour l'instant.")
    expect(pressed(view)).toEqual(['Dim 5'])
    view.view = { activities: [], entries: [] }
    expect(view.textContent).toContain("Aucune entrée pour l'instant.")
    expect(csvButton(view).getAttribute('aria-disabled')).toBe('true')
    expect(view.querySelector('table')).toBeNull()
  })

  it('falls back to the default day when the chosen day has no entry any more', () => {
    const { view } = mount()
    chip(view, 'Jeu 2').click()
    view.view = { activities: [], entries: fixtureAttendance.filter(e => e.id !== 'a-5') }
    expect(pressed(view)).toEqual(['Dim 5'])
  })

  const withJuly9 = [...fixtureAttendance, { id: 'n-9', adults: 1, children: 0, recordedAt: onJuly(9, 11, 0) }]

  it('recomputes the day chosen automatically once the festival days arrive after the entries', () => {
    const { view } = mount({ entries: withJuly9, editionDays: [], today: '2026-08-01' })
    expect(pressed(view)).toEqual(['Jeu 9'])
    view.editionDays = fixtureEditionDays
    expect(pressed(view)).toEqual(['Dim 5'])
  })

  it('keeps the day the person picked when the festival days arrive', () => {
    const { view } = mount({ entries: withJuly9, editionDays: [], today: '2026-08-01' })
    chip(view, 'Sam 4').click()
    view.editionDays = fixtureEditionDays
    expect(pressed(view)).toEqual(['Sam 4'])
  })

  it('keeps the day chosen automatically when the same festival days are set again (unrelated Crew change)', () => {
    const july4 = fixtureAttendance.filter(e => e.id === 'a-1')
    const { view } = mount({ entries: july4 })
    expect(pressed(view)).toEqual(['Sam 4'])
    view.view = { activities: [], entries: [...july4, { id: 'n-5', adults: 1, children: 0, recordedAt: onJuly(5, 11, 0) }] }
    expect(pressed(view)).toEqual(['Sam 4'])
    view.editionDays = [...fixtureEditionDays]
    expect(pressed(view)).toEqual(['Sam 4'])
  })

  it('keeps the day chosen automatically when new entries arrive', () => {
    const { view } = mount({ today: '2026-08-01' })
    expect(pressed(view)).toEqual(['Dim 5'])
    view.view = { activities: [], entries: [...withJuly9, { id: 'n-6', adults: 1, children: 0, recordedAt: onJuly(4, 18, 0) }] }
    expect(pressed(view)).toEqual(['Dim 5'])
  })

  it('renders no style attribute and has no axe violation, with and without entries', async () => {
    const { view } = mount()
    expect(view.querySelectorAll('[style]')).toHaveLength(0)
    expect((await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })).violations).toEqual([])
    view.view = { activities: [], entries: [] }
    expect(view.querySelectorAll('[style]')).toHaveLength(0)
    expect((await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })).violations).toEqual([])
  }, 20_000)
})
