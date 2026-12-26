import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { keycloakThemeCss } from './keycloakTheme'

const SOURCES = [
  'src/design-system/tokens/tokens.generated.css',
  'src/design-system/base.css',
  'src/design-system/components/button.css',
  'src/design-system/components/field.css',
  'src/design-system/components/notice.css',
  'src/design-system/components/page.css',
  'src/design-system/components/layout.css',
]

describe('keycloakThemeCss', () => {
  const css = keycloakThemeCss()

  it('concatenates tokens, base and the button, field, notice, page and layout bricks, in that order', () => {
    expect([...css.matchAll(/\/\* source: (\S+) \*\//g)].map(m => m[1])).toEqual(SOURCES)
    for (const source of SOURCES) {
      expect(css).toContain(`/* source: ${source} */\n${readFileSync(source, 'utf8')}`)
    }
  })

  it('switches to the contrast tokens under prefers-contrast: more, with the app selector', () => {
    expect(css).toMatch(/@media \(prefers-contrast: more\) \{\s*:root:not\(\[data-theme="normal"\]\) \{/)
  })

  it('the committed ds.css is the generator output', () => {
    expect(readFileSync('keycloak/themes/ludinator/login/resources/css/ds.css', 'utf8'), 'ds.css is stale: run npm run keycloak-theme').toBe(css)
  })
})
