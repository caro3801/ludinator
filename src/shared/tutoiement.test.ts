import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

/** The app speaks to its users with « tu »: no « vous » in any screen text (pages, components, catalogue). */
const SCANNED = ['src', 'index.html', 'fest.html', 'admin.html', 'design-system.html']
const VOUS = /\b(vous|votre|vos)\b/i
/** Second-person plural verbs (« Demandez », « réessayez »); the few French words ending in -ez that are not verbs are allowed. */
const VERB_EZ = /(?<![\p{L}])\p{L}+ez(?![\p{L}])/giu
const NOT_VERBS = new Set(['chez', 'assez', 'nez', 'rez'])
const saysVous = (line: string): boolean =>
  VOUS.test(line) || [...line.matchAll(VERB_EZ)].some(([word]) => !NOT_VERBS.has(word.toLowerCase()))

function sourceFiles(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path]
  return readdirSync(path).flatMap(name => sourceFiles(join(path, name)))
    .filter(file => /\.(ts|html)$/.test(file) && !/\.test\.ts$/.test(file))
}

describe('tutoiement guard', () => {
  it('scans the app sources and pages', () => {
    const files = SCANNED.flatMap(sourceFiles)
    expect(files).toEqual(expect.arrayContaining(['src/shell/adapters/ui/AppShell.ts', 'src/design-system/catalogue/catalogue.ts', 'index.html']))
  })

  it('never says vous, votre, vos, nor a verb in -ez', () => {
    const offenders = SCANNED.flatMap(sourceFiles).flatMap(file =>
      readFileSync(file, 'utf8').split('\n').flatMap((line, i) => (saysVous(line) ? [`${file}:${i + 1}`] : [])))
    expect(offenders).toEqual([])
  })
})
