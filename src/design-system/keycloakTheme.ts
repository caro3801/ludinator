import { readFileSync } from 'node:fs'

/** Design-system stylesheets the Keycloak login theme needs, in cascade order (repo-relative). */
const SOURCES = [
  'src/design-system/tokens/tokens.generated.css',
  'src/design-system/base.css',
  'src/design-system/components/button.css',
  'src/design-system/components/field.css',
  'src/design-system/components/notice.css',
  'src/design-system/components/page.css',
  'src/design-system/components/layout.css',
] as const

/**
 * The design-system CSS of the Keycloak login theme (`keycloak/themes/ludinator/login/resources/css/ds.css`):
 * tokens, base and the button, field, notice, page and layout bricks, each block preceded by its source path.
 * Paths are relative to the repository root, the working directory of npm scripts and tests.
 * Deterministic: same sources, same output (a guard test compares it with the committed file).
 */
export function keycloakThemeCss(): string {
  return SOURCES
    .map(source => `/* source: ${source} */\n${readFileSync(source, 'utf8')}`)
    .join('\n')
}
