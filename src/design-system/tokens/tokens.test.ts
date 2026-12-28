import { describe, expect, it } from 'vitest'
import { contrastRatio } from '../a11y/contrast'
import { contrastPairs, tokens } from './tokens'

describe('tokens', () => {
  it.each(['normal', 'contrast'] as const)('%s theme defines every semantic token', theme => {
    expect(Object.keys(tokens.themes[theme]).sort()).toEqual(Object.keys(tokens.themes.normal).sort())
  })

  it.each(['normal', 'contrast'] as const)('%s theme meets every declared contrast pair', theme => {
    const failures = contrastPairs
      .map(p => ({ ...p, ratio: contrastRatio(tokens.themes[theme][p.fg], tokens.themes[theme][p.bg]) }))
      .filter(p => p.ratio < p.min)
    expect(failures).toEqual([])
  })

  it('declares the pairs the components rely on', () => {
    const ids = contrastPairs.map(p => `${p.fg}/${p.bg}`)
    expect(ids).toEqual(expect.arrayContaining([
      'color-text/color-bg', 'color-text/color-surface', 'color-text-muted/color-surface',
      'color-on-accent/color-accent', 'color-accent/color-surface', 'color-accent-subtle-text/color-accent-subtle',
      'color-warning-text/color-warning-bg', 'color-success-text/color-success-bg',
      'color-on-danger/color-danger', 'color-danger-subtle-text/color-surface',
      'color-border-strong/color-surface', 'color-focus/color-surface',
    ]))
  })

  it('uses 3:1 for ui pairs and 4.5:1 for text pairs', () => {
    for (const p of contrastPairs) expect(p.min).toBe(p.kind === 'ui' ? 3 : 4.5)
  })

  it('declares the hardening pairs', () => {
    const ids = contrastPairs.map(p => `${p.fg}/${p.bg}`)
    expect(ids).toEqual(expect.arrayContaining([
      'color-accent/color-bg', 'color-border-strong/color-bg', 'color-accent-subtle-text/color-surface',
      'color-text/color-accent-subtle', 'color-danger/color-surface',
    ]))
  })

  it('declares the danger hover pair', () => {
    const ids = contrastPairs.map(p => `${p.fg}/${p.bg}/${p.kind}/${p.min}`)
    expect(ids).toContain('color-on-danger/color-danger-hover/text/4.5')
  })

  it('keeps the focus ring distinct from the accent fill (primary button, selected option)', () => {
    const ids = contrastPairs.map(p => `${p.fg}/${p.bg}/${p.kind}`)
    expect(ids).toContain('color-focus/color-accent/ui')
    expect(tokens.themes.normal['color-focus']).not.toBe(tokens.themes.normal['color-accent'])
  })

  it('declares every colour combination the component CSS uses', () => {
    const ids = contrastPairs.map(p => `${p.fg}/${p.bg}/${p.kind}`)
    expect(ids).toEqual(expect.arrayContaining([
      'color-text-muted/color-accent-subtle/text', // list meta on a hovered item
      'color-accent-subtle-text/color-bg/text', // ghost button / list add on the page
      'color-danger-subtle-text/color-bg/text', // field error on the page
      'color-danger/color-bg/ui', // invalid input border against the page
      'color-focus/color-focus-halo/ui', // focus ring against its own halo
    ]))
  })

  it('defines focus ring size tokens', () => {
    expect(tokens.scale['focus-ring-width']).toBe('3px')
    expect(tokens.scale['focus-ring-halo']).toBe('6px')
  })

  it('defines z-index scale tokens', () => {
    expect(tokens.scale['z-raised']).toBe('1')
    expect(tokens.scale['z-overlay']).toBe('100')
    expect(tokens.scale['z-toast']).toBe('1000')
  })

  it('defines the bottom navigation height (room reserved under the page content)', () => {
    expect(tokens.scale['bottom-nav-height']).toBe('4rem')
  })

  it('defines the app bar height (its minimum size and the room kept under it when focus scrolls)', () => {
    expect(tokens.scale['app-bar-height']).toBe('4rem')
  })

  it('defines the page max width (the readable column of a .ds-page)', () => {
    expect(tokens.scale['page-max-width']).toBe('60rem')
  })

  it('sets border-width per theme', () => {
    expect(tokens.themes.normal['border-width']).toBe('1px')
    expect(tokens.themes.contrast['border-width']).toBe('2px')
  })

  it('declares the notice pairs (text and border of each tone against its background)', () => {
    const ids = contrastPairs.map(p => `${p.fg}/${p.bg}/${p.kind}`)
    expect(ids).toEqual(expect.arrayContaining([
      'color-accent-subtle-text/color-accent-subtle/text', // info text
      'color-accent/color-accent-subtle/ui', // info border
      'color-warning-text/color-warning-bg/text', // warning text
      'color-warning-text/color-warning-bg/ui', // warning border
      'color-danger-subtle-text/color-surface/text', // danger text
      'color-danger/color-surface/ui', // danger border
    ]))
  })

  it('declares the key figures pairs (label and number on the surface), checked in both themes above', () => {
    const ids = contrastPairs.map(p => `${p.fg}/${p.bg}/${p.kind}`)
    expect(ids).toEqual(expect.arrayContaining([
      'color-text-muted/color-surface/text', // .ds-figures__label
      'color-text/color-surface/text', // .ds-figures__value
    ]))
  })

  it('declares the pairs of buttons placed on a warning notice (inline confirmation), checked in both themes above', () => {
    const ids = contrastPairs.map(p => `${p.fg}/${p.bg}/${p.kind}`)
    expect(ids).toEqual(expect.arrayContaining([
      'color-danger/color-warning-bg/ui', // danger button fill against the notice
      'color-border-strong/color-warning-bg/ui', // secondary button border against the notice
      'color-focus/color-warning-bg/ui', // focus ring on either button
      'color-focus/color-accent-subtle/ui', // focus ring on a pressed filter chip
    ]))
  })

  it('declares the chart series pairs against the surface and the page (ui, 3:1), checked in both themes above', () => {
    const ids = contrastPairs.map(p => `${p.fg}/${p.bg}/${p.kind}/${p.min}`)
    expect(ids).toEqual(expect.arrayContaining([
      'color-series-1/color-surface/ui/3',
      'color-series-2/color-surface/ui/3',
      'color-series-1/color-bg/ui/3', // the Fréquentation pane sits on the page background
      'color-series-2/color-bg/ui/3',
    ]))
  })

  it.each(['normal', 'contrast'] as const)('%s theme keeps the two chart series apart (>= 1.5:1 between them)', theme => {
    const t = tokens.themes[theme]
    expect(contrastRatio(t['color-series-1'], t['color-series-2'])).toBeGreaterThanOrEqual(1.5)
  })
})

describe('units', () => {
  const REM = {
    'space-1': '0.25rem', 'space-2': '0.5rem', 'space-3': '0.75rem', 'space-4': '1rem',
    'space-5': '1.5rem', 'space-6': '2rem', 'space-7': '3rem', 'space-8': '4rem',
    'font-size-xs': '0.75rem', 'font-size-sm': '0.875rem', 'font-size-md': '1rem',
    'font-size-lg': '1.125rem', 'font-size-xl': '1.375rem', 'font-size-2xl': '1.75rem',
    'target-min': '2.75rem', 'target-large': '3.25rem',
    'bottom-nav-height': '4rem', 'app-bar-height': '4rem',
  }
  it('spacing, text sizes, targets and bar heights are in rem (they follow the browser text size)', () => {
    const scaled = Object.entries(tokens.scale)
      .filter(([name]) => /^(space|font-size|target)-|^(app-bar|bottom-nav)-height$/.test(name))
    expect(Object.fromEntries(scaled)).toEqual(REM)
  })
  it('hairlines and radii stay in px', () => {
    const thin = [
      ...Object.entries(tokens.scale).filter(([name]) => /^(radius|focus-ring)-/.test(name)).map(([, v]) => v),
      tokens.themes.normal['border-width'], tokens.themes.contrast['border-width'],
    ]
    expect(thin).toHaveLength(7)
    for (const value of thin) expect(value).toMatch(/^\d+px$/)
  })
})
