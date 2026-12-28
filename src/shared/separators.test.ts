import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

/** No em dash nor « · » between two facts in any screen text (pages, components, catalogue, login pages); comments are left alone.
 * The dot of inclusive forms (« inscrit·e ») has no space around it. */
const SCANNED = ['src', 'keycloak/themes/ludinator/login', 'index.html', 'fest.html', 'admin.html', 'design-system.html']

const withoutComments = (source: string): string => source
  .replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|<#--[\s\S]*?-->/g, comment => comment.replace(/[^\n]/g, ''))
  .replace(/(^|\s)\/\/.*$/gm, '')
  .replace(/^#.*$/gm, '')

function sourceFiles(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path]
  return readdirSync(path).flatMap(name => sourceFiles(join(path, name)))
    .filter(file => /\.(ts|html|ftl|properties)$/.test(file) && !/\.test\.ts$/.test(file))
}

describe('separator guard', () => {
  it('scans the app sources, the pages and the login texts', () => {
    expect(SCANNED.flatMap(sourceFiles)).toEqual(expect.arrayContaining([
      'src/shell/domain/connectionLabel.ts', 'design-system.html', 'keycloak/themes/ludinator/login/messages/messages_fr.properties']))
  })

  it('sees screen text, not comments', () => {
    expect(withoutComments("const a = 'x — y' // b — c\n/* d — e */\n# f — g")).toBe("const a = 'x — y'\n\n")
  })

  it('never writes an em dash nor a « · » separator on screen', () => {
    const offenders = SCANNED.flatMap(sourceFiles).flatMap(file =>
      withoutComments(readFileSync(file, 'utf8')).split('\n').flatMap((line, i) => (/—|(?:^|\s|['"`])·(?:\s|$|['"`])/.test(line) ? [`${file}:${i + 1}`] : [])))
    expect(offenders).toEqual([])
  })
})
