import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

/** No em dash nor « · » between two facts in any screen text (pages, components, catalogue, login pages); comments are left alone.
 * The dot of inclusive forms (« inscrit·e ») has no space around it. */
const SCANNED = ['src', 'keycloak/themes/ludinator/login', 'index.html', 'fest.html', 'admin.html', 'design-system.html']

/** An em dash, or a middle dot that does not sit inside a word (« inscrit·e », `inscrit·${…}`), written as such or as an entity or escape. */
const SEPARATOR = /—|(?<!\p{L})·|·(?=\s|$|['"`<])|&(?:middot|mdash|#183|#8212|#x0*b7|#x2014);|\\u\{?0*(?:b7|2014)\b|\\xb7/iu

const withoutComments = (source: string): string => source
  .replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|<#--[\s\S]*?-->/g, comment => comment.replace(/[^\n]/g, ''))
  .replace(/(^|\s)\/\/.*$/gm, '')
  .replace(/^#.*$/gm, '')

function sourceFiles(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path]
  return readdirSync(path).flatMap(name => sourceFiles(join(path, name)))
    .filter(file => /\.(ts|css|html|ftl|properties)$/.test(file) && !/\.test\.ts$/.test(file))
}

describe('separator guard', () => {
  it('scans the app sources, the pages and the login texts', () => {
    expect(SCANNED.flatMap(sourceFiles)).toEqual(expect.arrayContaining([
      'src/shell/domain/connectionLabel.ts', 'design-system.html', 'keycloak/themes/ludinator/login/messages/messages_fr.properties']))
  })

  it('sees screen text, not comments', () => {
    expect(withoutComments("const a = 'x — y' // b — c\n/* d — e */\n# f — g")).toBe("const a = 'x — y'\n\n")
  })

  it.each([
    'a — b', 'a · b', "'·'", "' · '", '${a}·${b}', '${a}· ${b}', '${a} ·${b}', 'Bar· 18:00', '<span>·</span>',
    'content: "·"', 'a &middot; b', 'a &mdash; b', 'a &#183; b', "'\\u00b7 x'", "'\\u2014'", "'\\xb7'",
  ])('sees the separator in %s', text => expect(text).toMatch(SEPARATOR))

  it.each(['inscrit·e', 'inscrit·es', 'inscrit·${ending}', 'Seul·e sur ce créneau', '18:00–20:00', '&nbsp;'])(
    'leaves %s alone', text => expect(text).not.toMatch(SEPARATOR))

  it('never writes an em dash nor a « · » separator on screen', () => {
    const offenders = SCANNED.flatMap(sourceFiles).flatMap(file =>
      withoutComments(readFileSync(file, 'utf8')).split('\n').flatMap((line, i) => (SEPARATOR.test(line) ? [`${file}:${i + 1}`] : [])))
    expect(offenders).toEqual([])
  })
})
