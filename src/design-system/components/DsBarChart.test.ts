import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import axe from 'axe-core'
import { BAR_CHART_PLOT_HEIGHT, type BarChartDatum, type DsBarChart } from './DsBarChart'

const SAMPLE: BarChartDatum[] = [
  { label: '14 h', values: [10, 5] },
  { label: '15 h', values: [2, 1] },
  { label: '16 h', values: [0, 3] },
]

function make(data: BarChartDatum[] = SAMPLE, label: string | null = 'Samedi', series: string | null = 'Adultes|Enfants'): DsBarChart {
  const chart = document.createElement('ds-bar-chart')
  if (label !== null) chart.setAttribute('label', label)
  if (series !== null) chart.setAttribute('series', series)
  chart.data = data
  document.body.append(chart)
  return chart
}

const svgOf = (chart: HTMLElement) => chart.querySelector('svg')!
const barGroups = (chart: HTMLElement) => [...chart.querySelectorAll('svg g.ds-bar-chart__bar')]
const heightOf = (group: Element) =>
  [...group.querySelectorAll('rect')].reduce((sum, r) => sum + Number(r.getAttribute('height')), 0)

describe('ds-bar-chart', () => {
  beforeEach(() => { document.body.innerHTML = '' })

  it('renders a figure holding the svg', () => {
    const chart = make()
    expect(chart.querySelector(':scope figure.ds-bar-chart svg')).not.toBeNull()
  })

  it('draws one group of two stacked rects per bar', () => {
    const groups = barGroups(make())
    expect(groups).toHaveLength(3)
    for (const g of groups) expect(g.querySelectorAll('rect')).toHaveLength(2)
  })

  it('gives the tallest bar the full plot height, the others in proportion', () => {
    const groups = barGroups(make())
    expect(heightOf(groups[0])).toBe(BAR_CHART_PLOT_HEIGHT)
    expect(heightOf(groups[1])).toBeCloseTo(BAR_CHART_PLOT_HEIGHT * 3 / 15)
    expect(heightOf(groups[2])).toBeCloseTo(BAR_CHART_PLOT_HEIGHT * 3 / 15)
  })

  it('stacks the second series on top of the first (same column, touching)', () => {
    const [first] = barGroups(make())
    const [a, b] = [...first.querySelectorAll('rect')]
    expect(a.getAttribute('x')).toBe(b.getAttribute('x'))
    expect(Number(b.getAttribute('y')) + Number(b.getAttribute('height'))).toBeCloseTo(Number(a.getAttribute('y')))
    expect(Number(a.getAttribute('height'))).toBeCloseTo(BAR_CHART_PLOT_HEIGHT * 10 / 15)
  })

  it('colours the series by class (tokens), never with fill or style attributes', () => {
    const chart = make()
    const [a, b] = [...barGroups(chart)[0].querySelectorAll('rect')]
    expect(a.getAttribute('class')).toBe('ds-bar-chart__segment ds-bar-chart__segment--1')
    expect(b.getAttribute('class')).toBe('ds-bar-chart__segment ds-bar-chart__segment--2')
    expect(chart.querySelectorAll('[style], [fill], [font-size], [stroke]')).toHaveLength(0)
  })

  it('writes each bar label as SVG text under the bars', () => {
    const labels = [...make().querySelectorAll('svg text.ds-bar-chart__axis')].map(t => t.textContent)
    expect(labels).toEqual(['14 h', '15 h', '16 h'])
  })

  it('writes each bar total above it (the number is not told by the height alone)', () => {
    const totals = [...make().querySelectorAll('svg text.ds-bar-chart__total')].map(t => t.textContent)
    expect(totals).toEqual(['15', '3', '3'])
  })

  it('is an image summarised by its aria-label: peak in people, first hour on a tie', () => {
    const svg = svgOf(make([{ label: '14 h', values: [10, 5] }, { label: '15 h', values: [2, 1] }]))
    expect(svg.getAttribute('role')).toBe('img')
    expect(svg.getAttribute('aria-label')).toBe('Samedi : pic de 15 entrées à 14 h')
    document.body.innerHTML = ''
    const tie = svgOf(make([{ label: '10 h', values: [1, 2] }, { label: '11 h', values: [3, 0] }]))
    expect(tie.getAttribute('aria-label')).toBe('Samedi : pic de 3 entrées à 10 h')
  })

  it('says « 1 entrée » in the singular', () => {
    const svg = svgOf(make([{ label: '09 h', values: [0, 1] }]))
    expect(svg.getAttribute('aria-label')).toBe('Samedi : pic de 1 entrée à 09 h')
  })

  it('with no data: no bar and « aucune entrée »', () => {
    const chart = make([])
    expect(chart.querySelectorAll('rect')).toHaveLength(0)
    expect(svgOf(chart).getAttribute('aria-label')).toBe('Samedi : aucune entrée')
  })

  it('hides the svg internals from assistive technologies (the summary and the table carry the data)', () => {
    const svg = svgOf(make())
    for (const child of svg.children) expect(child.getAttribute('aria-hidden')).toBe('true')
  })

  it('shows a text legend: one swatch and series name per series', () => {
    const items = [...make().querySelectorAll('figure .ds-bar-chart__legend > li')]
    expect(items.map(i => i.textContent)).toEqual(['Adultes', 'Enfants'])
    expect(items[0].querySelector('.ds-bar-chart__swatch--1')?.getAttribute('aria-hidden')).toBe('true')
    expect(items[1].querySelector('.ds-bar-chart__swatch--2')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('re-renders when data, label or series change, without duplicating the figure', () => {
    const chart = make()
    chart.data = [{ label: '20 h', values: [4, 4] }]
    chart.setAttribute('label', 'Dimanche')
    chart.setAttribute('series', 'Grands|Petits')
    expect(chart.querySelectorAll('figure')).toHaveLength(1)
    expect(barGroups(chart)).toHaveLength(1)
    expect(svgOf(chart).getAttribute('aria-label')).toBe('Dimanche : pic de 8 entrées à 20 h')
    expect([...chart.querySelectorAll('.ds-bar-chart__legend > li')].map(i => i.textContent)).toEqual(['Grands', 'Petits'])
  })

  it('keeps its natural size in a keyboard-scrollable wrapper (axis text never shrinks on a phone)', () => {
    const chart = make()
    const scroll = chart.querySelector('figure > .ds-bar-chart__scroll')!
    expect(scroll.getAttribute('tabindex')).toBe('0')
    expect(scroll.getAttribute('role')).toBe('group')
    expect(scroll.getAttribute('aria-label')).toBe('Samedi')
    const svg = svgOf(chart)
    expect(svg.parentElement).toBe(scroll)
    const [, , w, h] = svg.getAttribute('viewBox')!.split(' ')
    expect(svg.getAttribute('width')).toBe(`${Number(w) / 16}rem`)
    expect(svg.getAttribute('height')).toBe(`${Number(h) / 16}rem`)
  })

  it('sizes its text in SVG units, so text and bars grow together with the browser text size', () => {
    const css = readFileSync('src/design-system/components/bar-chart.css', 'utf8')
    for (const name of ['axis', 'total']) {
      expect(css).toMatch(new RegExp(`\\.ds-bar-chart__${name}\\s*\\{[^}]*font-size:\\s*12px`))
    }
  })

  it('keeps the focused scroll wrapper and its scroll position when the data change (a new entry arrives)', () => {
    const chart = make()
    const figure = chart.querySelector('figure')
    const legend = chart.querySelector('.ds-bar-chart__legend')
    const scroll = chart.querySelector<HTMLElement>('.ds-bar-chart__scroll')!
    scroll.focus()
    scroll.scrollLeft = 120
    const scrolled = scroll.scrollLeft
    chart.data = [...SAMPLE, { label: '17 h', values: [1, 0] }]
    chart.setAttribute('label', 'Dimanche')
    chart.setAttribute('series', 'Grands|Petits')
    expect(chart.querySelector('figure')).toBe(figure)
    expect(chart.querySelector('.ds-bar-chart__legend')).toBe(legend)
    expect(chart.querySelector('.ds-bar-chart__scroll')).toBe(scroll)
    expect(document.activeElement).toBe(scroll)
    expect(scroll.scrollLeft).toBe(scrolled)
    expect(scroll.getAttribute('aria-label')).toBe('Dimanche')
    expect(barGroups(chart)).toHaveLength(4)
  })

  it('drops the wrapper name when the label is removed', () => {
    const chart = make()
    chart.removeAttribute('label')
    expect(chart.querySelector('.ds-bar-chart__scroll')!.hasAttribute('aria-label')).toBe(false)
  })

  it('does not duplicate the figure when reconnected', () => {
    const chart = make()
    document.body.append(chart)
    expect(chart.querySelectorAll('figure')).toHaveLength(1)
  })

  it('has no axe violations', async () => {
    const main = document.createElement('main')
    main.append(make())
    document.body.append(main)
    const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.violations.map(v => v.id)).toEqual([])
  })
})
