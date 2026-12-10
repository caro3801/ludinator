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

  it('defines z-index scale tokens', () => {
    expect(tokens.scale['z-raised']).toBe('1')
    expect(tokens.scale['z-overlay']).toBe('100')
    expect(tokens.scale['z-toast']).toBe('1000')
  })

  it('sets border-width per theme', () => {
    expect(tokens.themes.normal['border-width']).toBe('1px')
    expect(tokens.themes.contrast['border-width']).toBe('2px')
  })
})
