import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { body } from './testSupport'

const layout = () => readFileSync('src/design-system/components/layout.css', 'utf8')
const field = () => readFileSync('src/design-system/components/field.css', 'utf8')
const notice = () => readFileSync('src/design-system/components/notice.css', 'utf8')
it.each([
  ['.ds-sections', '--space-6'], ['.ds-sections--nested', '--space-5'], ['.ds-section', '--space-2'],
  ['.ds-stack', '--space-4'], ['.ds-stack--tight', '--space-2'],
  ['.ds-toolbar', '--space-2'], ['.ds-actions', '--space-2'], ['.ds-section__header', '--space-2'],
])('%s spaces its children with gap var(%s)', (selector, token) => {
  expect(body(layout(), selector)).toMatch(new RegExp(`gap:\\s*var\\(${token}\\)`))
})
it('an empty container takes no gap; live regions are left alone', () => {
  expect(body(layout(), '.ds-stack > :is(div, ul):empty:not([aria-live], [role="status"], [role="alert"])')).toMatch(/display:\s*none/)
  expect(body(layout(), '.ds-sections > :empty:not([aria-live], [role="status"], [role="alert"])')).toMatch(/display:\s*none/)
})
it('a stack keeps inline bricks at their natural width', () => {
  expect(body(layout(), '.ds-stack > :is(.ds-button:not(.ds-button--block), ds-segmented, ds-status, ds-stepper)')).toMatch(/align-self:\s*flex-start/)
})
it('section actions wrap below one another when they lack room', () => {
  expect(body(layout(), '.ds-section__actions')).toMatch(/flex-wrap:\s*wrap/)
})
it('a section heading wraps inside itself beside the actions, which go below rather than cut one of its words', () => {
  const heading = body(layout(), '.ds-section__heading')
  expect(heading).toMatch(/flex:\s*1 1 5rem/)
  // Its automatic minimum is its longest word (a word is only cut when wider than the whole line).
  expect(heading).not.toMatch(/min-inline-size/)
  expect(heading).toMatch(/max-inline-size:\s*100%/)
  const title = body(layout(), '.ds-section__heading > :is(h2, h3)')
  expect(title).toMatch(/overflow-wrap:\s*break-word/)
  expect(title).toMatch(/max-inline-size:\s*100%/)
  expect(heading).toMatch(/flex-wrap:\s*wrap/)
  expect(body(layout(), '.ds-section__heading, .ds-section__heading + .ds-section__actions')).toMatch(/align-self:\s*baseline/)
})
it('the count of a title is small, and on a phone always below it: its length never changes the height', () => {
  const count = body(layout(), '.ds-section__count')
  expect(count).toMatch(/font-size:\s*var\(--font-size-sm\)/)
  expect(count).toMatch(/color:\s*var\(--color-text-muted\)/)
  expect(layout()).toMatch(/@media \(max-width: 40rem\)\s*\{\s*\.ds-section__count \{ display: block; \}\s*\}/)
})
it('an empty field error takes no space but stays rendered (live region)', () => {
  const rule = body(field(), '.ds-field__error:empty')
  expect(rule).toMatch(/margin-block-start:\s*calc\(-1 \* var\(--space-1\)\)/)
  expect(rule).not.toMatch(/display/)
})
it.each(['.ds-section', '.ds-stack--tight'])('an empty status takes no space in %s but stays rendered (live region)', brick => {
  const rule = body(layout(), `${brick} > [role="status"]:empty`)
  expect(rule).toMatch(/position:\s*absolute/)
  expect(rule).not.toMatch(/display/)
})
it('in a drawer the toast has its own place under the body: it never lies over a field or a button', () => {
  const toast = readFileSync('src/design-system/components/toast.css', 'utf8')
  const region = body(toast, '.ds-drawer > .ds-toaster__region')
  expect(region).toMatch(/position:\s*static/)
  expect(region).toMatch(/flex:\s*none/)
  // A click beside the toast must not reach the dialog, which takes it for its backdrop and closes.
  expect(region).toMatch(/pointer-events:\s*auto/)
  expect(body(toast, '.ds-drawer > .ds-toaster__region:not(:empty)')).toMatch(/padding:\s*var\(--space-2\) var\(--space-4\)/)
  expect(body(toast, '.ds-drawer > .ds-toaster__region > .ds-toast')).toMatch(/max-inline-size:\s*100%/)
})
it('a field row keeps the button next to the input, whatever the error says', () => {
  expect(body(field(), '.ds-field__row')).toMatch(/display:\s*flex/)
  expect(body(field(), '.ds-field__row')).toMatch(/flex-wrap:\s*wrap/)
  expect(body(field(), '.ds-field__row > .ds-field__input')).toMatch(/flex:\s*1 1 8rem/)
})
it('toolbar fields can shrink below the width of their longest option', () => {
  expect(body(layout(), '.ds-toolbar > .ds-field')).toMatch(/min-inline-size:\s*0/)
  expect(body(layout(), '.ds-toolbar > .ds-field > .ds-field__input')).toMatch(/min-inline-size:\s*0/)
})
it('the notice slot carries the gutter, none inside a page', () => {
  expect(body(notice(), '.ds-notice-slot:not(:empty)')).toMatch(/padding:\s*var\(--space-4\)/)
  expect(body(notice(), '.ds-page .ds-notice-slot:not(:empty)')).toMatch(/padding:\s*0/)
  expect(body(notice(), '.ds-notice-slot:empty')).toMatch(/display:\s*none/)
  expect(notice()).not.toMatch(/\.ds-notice-slot\s*>\s*\.ds-notice/)
})
it('a notice without icon uses its full width; beside an icon, everything stays in the second column', () => {
  expect(body(notice(), '.ds-notice > *')).toMatch(/grid-column:\s*1 \/ -1/)
  expect(body(notice(), '.ds-notice > .ds-notice__icon')).toMatch(/grid-column:\s*1\s*;/)
  expect(body(notice(), '.ds-notice > .ds-notice__icon ~ *')).toMatch(/grid-column:\s*2/)
  // Set per element, these would beat the rules above and squeeze a notice without icon.
  for (const part of ['title', 'body', 'actions']) expect(body(notice(), `.ds-notice__${part}`)).not.toMatch(/grid-column/)
})
it('is imported by index.css', () => {
  expect(readFileSync('src/design-system/index.css', 'utf8')).toContain('./components/layout.css')
})
