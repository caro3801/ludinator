import '../../../../design-system/components/DsBarChart'
import type { DsBarChart } from '../../../../design-system/components/DsBarChart'
import { el, icon } from '../../../../shared/ui/dom'
import { guardedButton, replaceKeepingFocus } from '../../../../shared/ui/guardedButton'
import { CURRENT_EDITION } from '../../../../shared/edition'
import type { FestView } from '../../../application/programme/FestView'
import { attendanceCsv } from '../../../application/attendance/attendanceCsv'
import { attendanceView, defaultDay, shortDayLabel, type AttendanceDay } from '../../../application/attendance/attendanceView'
import type { FileDownloader } from '../../../ports/FileDownloader'
import { BrowserFileDownloader } from '../../download/BrowserFileDownloader'

const EMPTY = "Aucune entrée pour l'instant."
const CSV_NAME = `frequentation-${CURRENT_EDITION.id}.csv`
const CSV_TYPE = 'text/csv;charset=utf-8'

let nextId = 0

const pad = (n: number): string => String(n).padStart(2, '0')

/** A header cell (`scope` col or row), numbers aligned at the end when `num`. */
function header(text: string, scope: 'col' | 'row', num = false): HTMLTableCellElement {
  const th = el('th', num ? 'ds-table__num' : undefined, text)
  th.scope = scope
  return th
}

const numberCell = (value: number): HTMLTableCellElement => el('td', 'ds-table__num', String(value))

/**
 * « Fréquentation » pane: the projected entries per hour, day by day. One chip per day (« Sam 4 », a day
 * out of the festival named « … (hors festival) »), the chosen day as a stacked chart (adults / children)
 * and as a table (the accessible source), and the CSV of every day. The chosen day, the chips, the chart
 * and the table wrapper are kept across states, so a new entry changes the figures without losing the
 * day or the focus.
 */
export class AttendanceView extends HTMLElement {
  /** Injectable for tests; defaults to a browser download. */
  downloader: FileDownloader = new BrowserFileDownloader()
  /** Local date of today, AAAA-MM-JJ: the day shown first when it has entries. */
  today: () => string = () => {
    const now = new Date()
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  }

  private currentView: FestView = { activities: [], entries: [] }
  private days: readonly string[] = []
  private attendance: AttendanceDay[] = []
  private selected: string | null = null
  /** True once the person clicked a chip: their day is kept when the festival days change. */
  private picked = false
  private renderedChips = ''
  private built = false

  private readonly chipGroup = el('div', 'ds-chips')
  private readonly content = el('div', 'ds-stack')
  private readonly chart = el('ds-bar-chart') as DsBarChart
  private readonly caption = el('caption')
  private readonly tableScroll = el('div', 'ds-table-scroll')
  private readonly empty = el('p', undefined, EMPTY)
  private readonly csvButton = guardedButton('Télécharger (CSV)', 'secondary', false, () => this.download())

  constructor() {
    super()
    this.chipGroup.setAttribute('role', 'group')
    this.chipGroup.setAttribute('aria-label', 'Jours')
    this.chart.setAttribute('series', 'Adultes|Enfants')
    this.caption.id = `attendance-caption-${++nextId}`
    // Kept at its natural width: a narrow screen scrolls it, by keyboard too.
    this.tableScroll.setAttribute('role', 'region')
    this.tableScroll.setAttribute('aria-labelledby', this.caption.id)
    this.tableScroll.tabIndex = 0
  }

  get view(): FestView { return this.currentView }
  set view(view: FestView) {
    this.currentView = view
    this.update()
  }

  get editionDays(): readonly string[] { return this.days }
  set editionDays(days: readonly string[]) {
    // Every Crew state sets a new array: only a change of the days themselves may move the day.
    const changed = days.join('|') !== this.days.join('|')
    this.days = days
    // A day chosen automatically may have been chosen while the festival days were unknown.
    if (changed && !this.picked) this.selected = null
    this.update()
  }

  connectedCallback(): void {
    if (!this.built) {
      this.built = true
      this.classList.add('ds-section')
      const heading = el('h2', undefined, 'Fréquentation par heure')
      heading.id = `attendance-title-${++nextId}`
      this.setAttribute('role', 'region')
      this.setAttribute('aria-labelledby', heading.id)
      this.replaceChildren(heading, el('div', 'ds-stack', this.chipGroup, this.content, el('div', 'ds-actions', this.csvButton)))
    }
    this.update()
  }

  private update(): void {
    this.attendance = attendanceView(this.currentView.entries, this.days)
    if (!this.attendance.some(d => d.date === this.selected)) {
      this.selected = defaultDay(this.attendance, this.today())
      this.picked = false
    }
    if (this.attendance.length === 0) this.csvButton.setAttribute('aria-disabled', 'true')
    else this.csvButton.removeAttribute('aria-disabled')
    this.renderChips()
    this.renderDay()
  }

  /** Chips kept between updates (focus stays on the clicked chip); rebuilt, focus kept by key, only if the days change. */
  private renderChips(): void {
    const key = this.attendance.map(d => `${d.date}:${d.festival}`).join('|')
    if (key !== this.renderedChips) {
      this.renderedChips = key
      replaceKeepingFocus(this.chipGroup, this.attendance.map(day => {
        const chip = el('button', 'ds-chip')
        chip.type = 'button'
        chip.dataset.key = day.date
        chip.addEventListener('click', () => {
          this.selected = day.date
          this.picked = true
          this.renderChips()
          this.renderDay()
        })
        return chip
      }))
    }
    this.chipGroup.hidden = this.attendance.length === 0
    this.attendance.forEach((day, i) => {
      const chip = this.chipGroup.children[i] as HTMLButtonElement
      const pressed = day.date === this.selected
      chip.setAttribute('aria-pressed', String(pressed))
      // « (hors festival) » is read in the name, after the visible label (WCAG 2.5.3): no aria-label.
      chip.replaceChildren(...(pressed ? [icon('check')] : []), shortDayLabel(day.date),
        ...(day.festival ? [] : [' ', el('span', 'ds-visually-hidden', '(hors festival)')]))
    })
  }

  private renderDay(): void {
    const day = this.attendance.find(d => d.date === this.selected)
    if (!day) {
      if (this.content.firstChild !== this.empty) this.content.replaceChildren(this.empty)
      return
    }
    if (this.content.firstChild !== this.chart) this.content.replaceChildren(this.chart, this.tableScroll)
    this.chart.setAttribute('label', day.label)
    this.chart.data = day.hours.map(h => ({ label: `${pad(h.hour)} h`, values: [h.adults, h.children] as const }))
    this.caption.textContent = `Entrées par heure, ${day.label}`
    this.tableScroll.replaceChildren(this.table(day))
  }

  private table(day: AttendanceDay): HTMLTableElement {
    const adults = day.hours.reduce((n, h) => n + h.adults, 0)
    const children = day.hours.reduce((n, h) => n + h.children, 0)
    return el('table', 'ds-table',
      this.caption,
      el('thead', undefined, el('tr', undefined,
        header('Heure', 'col'), header('Adultes', 'col', true), header('Enfants', 'col', true), header('Total', 'col', true))),
      el('tbody', undefined, ...day.hours.map(h => el('tr', undefined,
        header(h.label, 'row'), numberCell(h.adults), numberCell(h.children), numberCell(h.total)))),
      el('tfoot', undefined, el('tr', undefined,
        header('Total', 'row'), numberCell(adults), numberCell(children), numberCell(day.total))),
    )
  }

  private download(): void {
    this.downloader.download(CSV_NAME, attendanceCsv(this.attendance), CSV_TYPE)
  }
}

if (!customElements.get('attendance-view')) customElements.define('attendance-view', AttendanceView)

declare global {
  interface HTMLElementTagNameMap {
    'attendance-view': AttendanceView
  }
}
