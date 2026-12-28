import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { body } from './testSupport'

const css = (file: string) => readFileSync(`src/design-system/${file}`, 'utf8')

it.each([
  ['h1', '--font-size-2xl'], ['h2', '--font-size-xl'], ['h3', '--font-size-lg'],
])('%s is sized by var(%s)', (selector, token) => {
  expect(body(css('base.css'), selector)).toMatch(new RegExp(`font-size:\\s*var\\(${token}\\)`))
})

it.each([
  ['base.css', 'h1, h2, h3', 'overflow-wrap: anywhere'],
  ['components/segmented.css', 'ds-segmented', 'flex-wrap: wrap'],
  ['components/chip.css', '.ds-chips--joined', 'gap: var(--border-width)'],
  ['components/layout.css', '.ds-toolbar__search', 'flex: 1 1 16rem'],
  ['components/layout.css', '.ds-toolbar__search', 'min-inline-size: 0'],
  ['components/search.css', '.ds-search', 'min-inline-size: 0'],
  ['components/search.css', '.ds-search > .ds-field__input', 'min-inline-size: 0'],
  ['components/menu.css', '.ds-menu__item', 'overflow-wrap: anywhere'],
  ['components/list.css', '.ds-list > li', 'flex-wrap: wrap'],
  ['components/list.css', '.ds-list__item', 'flex: 1 1 5rem'],
  ['components/list.css', '.ds-list__item', 'min-inline-size: 0'],
  ['components/list.css', '.ds-list__item', 'overflow-wrap: anywhere'],
  // A short text to read at a glance (hours) keeps its line: on a phone its buttons go below, together.
  ['components/list.css', '.ds-list__item--line', 'flex-basis: min(100%, 11rem)'],
  ['components/list.css', '.ds-list__actions', 'flex-wrap: wrap'],
  // Statuses under a title, in the same item: they wrap, and never widen the row.
  ['components/list.css', '.ds-list__statuses', 'flex-wrap: wrap'],
  ['components/list.css', '.ds-list__statuses', 'gap: var(--space-1)'],
  // Facts side by side without a separator: the gap tells them apart.
  ['components/layout.css', '.ds-parts', 'flex-wrap: wrap'],
  ['components/layout.css', '.ds-parts', 'column-gap: var(--space-3)'],
  ['components/list.css', '.ds-list__item--open::after', 'content: ""'],
  ['components/list.css', '.ds-list__item--open::after', 'border-color: var(--color-text-muted)'],
  ['components/layout.css', '.ds-section__heading', 'flex: 1 1 5rem'],
  // Toast: with enlarged text the message keeps a readable width, its buttons go below.
  ['components/toast.css', '.ds-toast', 'flex-wrap: wrap'],
  ['components/toast.css', '.ds-toast__message', 'flex: 1 1 5rem'],
  ['components/disclosure.css', '.ds-disclosure__summary > span', 'min-inline-size: 0'],
  ['components/disclosure.css', '.ds-disclosure__summary > span', 'overflow-wrap: anywhere'],
  ['components/figures.css', '.ds-figures__item', 'flex: 1 1 auto'],
  ['components/figures.css', '.ds-figures__item', 'min-inline-size: min-content'],
  ['components/stepper.css', 'ds-stepper', 'min-inline-size: 0'],
  ['components/stepper.css', 'ds-stepper', 'max-inline-size: 100%'],
  ['components/stepper.css', '.ds-stepper', 'flex-wrap: wrap'],
  ['components/stepper.css', '.ds-stepper__controls', 'flex-wrap: wrap'],
  ['components/stepper.css', '.ds-stepper__controls', 'gap: var(--space-2)'],
  ['catalogue/catalogue.css', '.ds-cat-swatches', 'minmax(min(100%, calc(var(--space-8) * 4)), 1fr)'],
  ['catalogue/catalogue.css', '.ds-cat-icons', 'minmax(min(100%, calc(var(--space-8) * 3)), 1fr)'],
])('%s: %s has %s', (file, selector, declaration) => {
  expect(body(css(file), selector)).toContain(declaration)
})

it('a toast is compact when the text is enlarged on a phone: its buttons share a row, a drawer keeps room for its fields', () => {
  const narrow = css('components/toast.css').split('@media (max-width: 20rem)')[1] ?? ''
  expect(narrow).toMatch(/\.ds-toast \{ gap: var\(--space-1\); padding: var\(--space-2\) var\(--space-1\); \}/)
  expect(narrow).toMatch(/\.ds-toast > \.ds-toast__action \{ padding-inline: var\(--space-1\); \}/)
  expect(narrow).toMatch(/\.ds-drawer > \.ds-toaster__region:not\(:empty\) \{ padding: 0; \}/)
})

it('a status is tighter when the text is enlarged on a phone: its words are not broken', () => {
  expect(css('components/status.css')).toMatch(
    /@media \(max-width: 20rem\) \{\s*ds-status \{ gap: var\(--space-1\); padding-inline: var\(--space-1\); \}\s*\}/)
})

it('a drawer title is smaller when the text is enlarged on a phone: it stays above the content and must leave it room', () => {
  expect(css('components/drawer.css')).toMatch(
    /@media \(max-width: 20rem\) \{\s*\.ds-drawer__title \{ font-size: var\(--font-size-lg\); \}\s*\}/)
})

const LONE = '.ds-list > li:has(> :is(.ds-list__item, .ds-list__add):only-child)'
const ACTION_ROW = '.ds-list > li:has(> :is(.ds-button, .ds-list__actions, .ds-stack))'

it.each([
  // Segmented: one line on a phone; wrapped, the gaps draw the separators between options and lines alike.
  ['components/segmented.css', 'ds-segmented', /gap:\s*var\(--border-width\)/],
  ['components/segmented.css', 'ds-segmented', /background:\s*var\(--color-border-strong\)/],
  ['components/segmented.css', 'ds-segmented', /overflow:\s*clip/],
  ['components/segmented.css', 'ds-segmented:has(> button:focus-visible)', /overflow:\s*visible/],
  ['components/segmented.css', 'ds-segmented > button', /padding:\s*var\(--space-2\);/],
  // Rows with an action: the row carries the 8px, the text no longer adds its own above and below.
  ['components/list.css', ACTION_ROW, /padding:\s*var\(--space-2\)/],
  ['components/list.css', ACTION_ROW, /justify-content:\s*flex-end/],
  ['components/list.css', `${ACTION_ROW} > .ds-list__item`, /padding-block:\s*0/],
  ['components/list.css', `${ACTION_ROW} > .ds-list__item`, /padding-inline-start:\s*var\(--space-2\)/],
  // A row that is only one item or « + » button: its hover background fills the row, corners included.
  ['components/list.css', LONE, /padding-inline-end:\s*0/],
  ['components/list.css', '.ds-list > li:first-child > :is(.ds-list__item, .ds-list__add):only-child', /border-start-start-radius:[^;]*;\s*border-start-end-radius:/],
  ['components/list.css', '.ds-list > li:last-child > :is(.ds-list__item, .ds-list__add):only-child', /border-end-start-radius:[^;]*;\s*border-end-end-radius:/],
  ['components/list.css', '.ds-list > li > .ds-list__actions', /justify-content:\s*flex-end/],
  ['components/list.css', '.ds-list > li > .ds-stack', /flex:\s*1 1 100%/],
  ['components/list.css', '.ds-list__item:has(> .ds-field)', /flex-basis:\s*min\(100%, 16rem\)/],
  // Two counters side by side: a gap wider than the one between the buttons of each.
  ['components/card.css', '.ds-card__actions:has(> ds-stepper)', /column-gap:\s*var\(--space-5\)/],
  ['components/list.css', '.ds-list__item > ds-status', /align-self:\s*flex-start/],
  // Notice: a long word, in the text or in a button, breaks rather than widening the page.
  ['components/notice.css', '.ds-notice', /grid-template-columns:\s*auto minmax\(0, 1fr\)/],
  ['components/notice.css', '.ds-notice', /overflow-wrap:\s*anywhere/],
])('%s: %s matches %s', (file, selector, declaration) => {
  expect(body(css(file), selector)).toMatch(declaration)
})

it('segmented: no separator border on an option, and visible gaps in forced colours', () => {
  const segmented = css('components/segmented.css')
  expect(segmented).not.toMatch(/border-inline-start/)
  expect(segmented).toMatch(/@media \(forced-colors: active\)\s*\{(?:[^{}]*\{[^{}]*\})*\s*ds-segmented \{ background: CanvasText; \}/)
})

it('segmented: on the narrowest phones the options share the whole width', () => {
  expect(css('components/segmented.css')).toMatch(
    /@media \(max-width: 24rem\)\s*\{\s*ds-segmented \{ inline-size: 100%; \}\s*ds-segmented > button \{ padding-inline: var\(--space-1\); \}/)
})

describe('a list in a disclosure: a single frame, that of what holds them', () => {
  const rule = (selector: string) => body(css('components/disclosure.css'), selector)

  it('the list has no frame nor padding of its own, a line separates it from the summary', () => {
    const list = rule('.ds-disclosure > .ds-list')
    expect(list).toMatch(/padding:\s*0/)
    expect(list).toMatch(/border-width:\s*var\(--border-width\) 0 0/)
  })

  it('in a row of another list, the disclosure has no frame either and lines up with the text of the rows', () => {
    expect(rule('.ds-list__item > .ds-disclosure')).toMatch(/border:\s*0/)
    expect(rule('.ds-list__item > .ds-disclosure > .ds-disclosure__summary')).toMatch(/padding-inline:\s*0/)
  })
})
