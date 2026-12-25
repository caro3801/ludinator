import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const GUARDED = [
  'src/design-system/base.css',
  'src/design-system/components',
  'src/design-system/catalogue/catalogue.css',
  'keycloak/themes/ludinator/login/resources/css/login.css',
]

function cssFiles(paths: string[]): string[] {
  return paths.flatMap(p =>
    statSync(p).isDirectory()
      ? cssFiles(readdirSync(p).map(name => join(p, name))).sort()
      : p.endsWith('.css') ? [p] : [],
  )
}

const lines = (file: string): string[] => readFileSync(file, 'utf8').split('\n')

const definedTokens = new Set(
  [...readFileSync('src/design-system/tokens/tokens.generated.css', 'utf8').matchAll(/^\s*--([\w-]+)\s*:/gm)].map(m => m[1]),
)

/** Custom properties declared inside a CSS text (e.g. `--duration: 0ms` overrides in base.css). */
const locallyDeclared = (css: string): string[] => [...css.matchAll(/(?:^|[;{\s])--([\w-]+)\s*:/g)].map(m => m[1])

function unknownVars(css: string, known: ReadonlySet<string>): string[] {
  return [...css.matchAll(/var\(\s*--([\w-]+)/g)].map(m => m[1]).filter(name => !known.has(name))
}

const colourLiteral = /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i
const literalZIndex = /z-index\s*:\s*-?\d/

describe('tokens-only guard', () => {
  it('scans the base, every component stylesheet, the catalogue and the Keycloak login layout', () => {
    const files = cssFiles(GUARDED)
    expect(files).toEqual(expect.arrayContaining([
      'src/design-system/base.css',
      'src/design-system/components/button.css',
      'src/design-system/catalogue/catalogue.css',
      'keycloak/themes/ludinator/login/resources/css/login.css',
    ]))
  })

  it('component and base CSS use only design tokens for colours', () => {
    const offenders = cssFiles(GUARDED)
      .flatMap(f => lines(f).filter(l => colourLiteral.test(l)).map(l => `${f}: ${l.trim()}`))
    expect(offenders).toEqual([])
  })

  it('every var(--name) referenced exists in tokens.generated.css', () => {
    const offenders = cssFiles(GUARDED).flatMap(f => {
      const css = readFileSync(f, 'utf8')
      const known = new Set([...definedTokens, ...locallyDeclared(css)])
      return unknownVars(css, known).map(name => `${f}: --${name}`)
    })
    expect(offenders).toEqual([])
  })

  it('the var() check catches a typo', () => {
    expect(unknownVars('a { color: var(--color-txet); }', definedTokens)).toEqual(['color-txet'])
    expect(unknownVars('a { color: var(--color-text); }', definedTokens)).toEqual([])
  })

  it('uses z-index tokens, never literal z-index values', () => {
    const offenders = cssFiles(GUARDED)
      .flatMap(f => lines(f).filter(l => literalZIndex.test(l)).map(l => `${f}: ${l.trim()}`))
    expect(offenders).toEqual([])
  })

  it('draws the focus ring with the focus-ring size tokens, no literal sizes', () => {
    const css = readFileSync('src/design-system/base.css', 'utf8')
    const rule = css.match(/:focus-visible\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(rule).toMatch(/outline:\s*var\(--focus-ring-width\)\s+solid\s+var\(--color-focus\)/)
    expect(rule).toMatch(/box-shadow:\s*0 0 0 var\(--focus-ring-halo\)\s+var\(--color-focus-halo\)/)
    expect(rule).not.toMatch(/\d+px/)
  })

  it('base.css hides [hidden] even on bricks that set their own display (ds-status, flex rows)', () => {
    const css = readFileSync('src/design-system/base.css', 'utf8')
    expect(css).toMatch(/\[hidden\]\s*\{\s*display:\s*none\s*!important;?\s*\}/)
  })

  it('danger buttons hover with the danger-hover token', () => {
    const css = readFileSync('src/design-system/components/button.css', 'utf8')
    expect(css).toMatch(/\.ds-button--danger:hover\s*\{[^}]*var\(--color-danger-hover\)/)
  })
})

describe('stylesheet hygiene', () => {
  const read = (name: string) => readFileSync(`src/design-system/components/${name}`, 'utf8')

  it('icon.css targets the ds-icon element only (DsIcon never sets a .ds-icon class)', () => {
    expect(read('icon.css')).not.toMatch(/\.ds-icon\b/)
    expect(read('icon.css')).toMatch(/ds-icon svg/)
  })

  it('field.css declares no transition (no property of the input changes on interaction)', () => {
    expect(read('field.css')).not.toMatch(/transition/)
  })

  it('button.css has no contrast-only secondary override (it would undo the dashed disabled border)', () => {
    expect(read('button.css')).not.toMatch(/\]\s*\.ds-button--secondary/)
  })
})
