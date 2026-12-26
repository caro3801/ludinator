const SVG_NS = 'http://www.w3.org/2000/svg'

/** Height (SVG user units) of the tallest bar; the others are drawn in proportion. */
export const BAR_CHART_PLOT_HEIGHT = 160
const SLOT_WIDTH = 48
const BAR_WIDTH = 32
const TOP_ROOM = 20 // the total written above the tallest bar
const AXIS_ROOM = 24 // the bar labels under the baseline
const TOTAL_GAP = 4
const AXIS_BASELINE = 16
const UNITS_PER_REM = 16 // natural size of the picture: it follows the browser text size

export interface BarChartDatum {
  readonly label: string
  readonly values: readonly [number, number]
}

const total = (d: BarChartDatum): number => d.values[0] + d.values[1]

const entries = (n: number): string => `${n} ${n === 1 ? 'entrée' : 'entrées'}`

/** « {label} : pic de {N} entrées à {bar} » (first bar on a tie), or « {label} : aucune entrée ». */
function summary(label: string, data: readonly BarChartDatum[]): string {
  const peak = data.reduce<BarChartDatum | null>((best, d) => (best === null || total(d) > total(best) ? d : best), null)
  const text = peak === null || total(peak) === 0 ? 'aucune entrée' : `pic de ${entries(total(peak))} à ${peak.label}`
  return label === '' ? text.charAt(0).toUpperCase() + text.slice(1) : `${label} : ${text}`
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag)
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value))
  return node
}

function text(className: string, x: number, y: number, content: string): SVGTextElement {
  const t = svg('text', { class: className, x, y, 'aria-hidden': 'true' })
  t.textContent = content
  return t
}

/**
 * Stacked bar chart of two series (e.g. adults / children per hour). Light DOM:
 * a <figure> with a text legend and an <svg role="img"> summarised by its aria-label.
 * The chart is a picture: the data itself must also be given as a table (.ds-table) next to it.
 * Geometry lives in SVG attributes; colours and text sizes come from classes (bar-chart.css). The svg is sized
 * in rem (16 units = 1rem), so bars and text grow together with the browser text size.
 */
export class DsBarChart extends HTMLElement {
  static observedAttributes = ['label', 'series']

  private chartData: readonly BarChartDatum[] = []

  get data(): readonly BarChartDatum[] {
    return this.chartData
  }

  set data(next: readonly BarChartDatum[]) {
    this.chartData = next
    if (this.isConnected) this.render()
  }

  connectedCallback(): void {
    this.render()
  }

  attributeChangedCallback(): void {
    if (this.isConnected) this.render()
  }

  private chartFigure: HTMLElement | null = null
  private chartLegend: HTMLUListElement | null = null
  private chartScroll: HTMLDivElement | null = null

  /**
   * The figure, legend and scroll wrapper are built once and kept: a re-render (a new entry
   * arriving) replaces only the legend items and the svg, so a focused, scrolled wrapper keeps
   * its focus and scroll position.
   */
  private render(): void {
    const label = this.getAttribute('label') ?? ''
    const { figure, legend, scroll } = this.frame()
    if (figure.parentElement !== this) this.replaceChildren(figure)
    legend.replaceChildren(...this.legendItems())
    if (label === '') scroll.removeAttribute('aria-label')
    else scroll.setAttribute('aria-label', label)
    const previous = scroll.querySelector(':scope > svg')
    const next = this.chart(label)
    if (previous) previous.replaceWith(next)
    else scroll.append(next)
  }

  private frame(): { figure: HTMLElement, legend: HTMLUListElement, scroll: HTMLDivElement } {
    if (this.chartFigure && this.chartLegend && this.chartScroll) {
      return { figure: this.chartFigure, legend: this.chartLegend, scroll: this.chartScroll }
    }
    const figure = document.createElement('figure')
    figure.className = 'ds-bar-chart'
    const legend = document.createElement('ul')
    legend.className = 'ds-bar-chart__legend'
    const scroll = document.createElement('div')
    scroll.className = 'ds-bar-chart__scroll'
    // Kept at its natural size (axis text never shrinks): a narrow screen scrolls it, by keyboard too.
    scroll.setAttribute('tabindex', '0')
    scroll.setAttribute('role', 'group')
    figure.append(legend, scroll)
    this.chartFigure = figure
    this.chartLegend = legend
    this.chartScroll = scroll
    return { figure, legend, scroll }
  }

  private legendItems(): HTMLLIElement[] {
    const names = (this.getAttribute('series') ?? '').split('|').map(s => s.trim())
    return names.slice(0, 2).map((name, i) => {
      const swatch = document.createElement('span')
      swatch.className = `ds-bar-chart__swatch ds-bar-chart__swatch--${i + 1}`
      swatch.setAttribute('aria-hidden', 'true')
      const item = document.createElement('li')
      item.append(swatch, name)
      return item
    })
  }

  private chart(label: string): SVGSVGElement {
    const data = this.chartData
    const width = Math.max(1, data.length) * SLOT_WIDTH
    const height = TOP_ROOM + BAR_CHART_PLOT_HEIGHT + AXIS_ROOM
    const baseline = TOP_ROOM + BAR_CHART_PLOT_HEIGHT
    const root = svg('svg', {
      viewBox: `0 0 ${width} ${height}`,
      width: `${width / UNITS_PER_REM}rem`,
      height: `${height / UNITS_PER_REM}rem`,
      role: 'img',
    })
    root.setAttribute('aria-label', summary(label, data))
    root.append(svg('line', { class: 'ds-bar-chart__baseline', x1: 0, y1: baseline, x2: width, y2: baseline, 'aria-hidden': 'true' }))
    const max = Math.max(0, ...data.map(total))
    data.forEach((d, i) => {
      const x = i * SLOT_WIDTH + (SLOT_WIDTH - BAR_WIDTH) / 2
      const centre = i * SLOT_WIDTH + SLOT_WIDTH / 2
      const [h1, h2] = d.values.map(v => (max === 0 ? 0 : (v / max) * BAR_CHART_PLOT_HEIGHT))
      const group = svg('g', { class: 'ds-bar-chart__bar', 'aria-hidden': 'true' })
      group.append(
        svg('rect', { class: 'ds-bar-chart__segment ds-bar-chart__segment--1', x, y: baseline - h1, width: BAR_WIDTH, height: h1 }),
        svg('rect', { class: 'ds-bar-chart__segment ds-bar-chart__segment--2', x, y: baseline - h1 - h2, width: BAR_WIDTH, height: h2 }),
      )
      root.append(
        group,
        text('ds-bar-chart__total', centre, baseline - h1 - h2 - TOTAL_GAP, String(total(d))),
        text('ds-bar-chart__axis', centre, baseline + AXIS_BASELINE, d.label),
      )
    })
    return root
  }
}

if (!customElements.get('ds-bar-chart')) customElements.define('ds-bar-chart', DsBarChart)

declare global {
  interface HTMLElementTagNameMap {
    'ds-bar-chart': DsBarChart
  }
}
