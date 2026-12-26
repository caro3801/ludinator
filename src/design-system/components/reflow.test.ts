import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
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
  ['components/list.css', '.ds-list > li', 'flex-wrap: wrap'],
  ['components/list.css', '.ds-list__item', 'flex: 1 1 5rem'],
  ['components/list.css', '.ds-list__item', 'min-inline-size: 0'],
  ['components/list.css', '.ds-list__actions', 'flex-wrap: wrap'],
  ['components/list.css', '.ds-list__item--open::after', 'content: ""'],
  ['components/list.css', '.ds-list__item--open::after', 'border-color: var(--color-text-muted)'],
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
