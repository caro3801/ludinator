import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { generateCss } from './generateCss'

describe('generateCss', () => {
  const css = generateCss()

  it('emits normal theme and scale on :root', () => {
    expect(css).toContain(':root {')
    expect(css).toContain('--color-accent: #4f46e5;')
    expect(css).toContain('  --space-1: 0.25rem;')
  })

  it('emits the contrast theme, forced and following the OS', () => {
    expect(css).toContain(':root[data-theme="contrast"] {')
    expect(css).toContain('@media (prefers-contrast: more) {')
    expect(css).toContain(':root:not([data-theme="normal"]) {')
  })

  it('orders root, forced contrast, then media query', () => {
    const a = css.indexOf(':root {')
    const b = css.indexOf(':root[data-theme="contrast"] {')
    const c = css.indexOf('@media (prefers-contrast: more) {')
    expect(a).toBeGreaterThanOrEqual(0)
    expect(b).toBeGreaterThan(a)
    expect(c).toBeGreaterThan(b)
  })

  it('matches the committed generated file', () => {
    expect(readFileSync('src/design-system/tokens/tokens.generated.css', 'utf8')).toBe(generateCss())
  })
})
