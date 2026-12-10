import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const PAGES = ['index.html', 'update.html', 'fest.html', 'admin.html']
const read = (file: string): string => readFileSync(file, 'utf8')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.test\.ts$/.test(name) ? [] : [path]
  })
}

describe('pages use the shared shell', () => {
  for (const page of PAGES) {
    describe(page, () => {
      const html = read(page)
      const head = html.slice(0, html.indexOf('</head>'))

      it('contains exactly one <app-shell>', () => {
        expect(html.match(/<app-shell/g) ?? []).toHaveLength(1)
      })

      it('loads the shell entry as a module in the <head> (theme applied early)', () => {
        expect(head).toContain('<script type="module" src="/src/shell/shell.ts"></script>')
        expect(html.match(/\/src\/shell\/shell\.ts/g) ?? []).toHaveLength(1)
      })

      it('puts <app-shell> first in <body>', () => {
        expect(html).toMatch(/<body[^>]*>\s*<app-shell><\/app-shell>/)
      })

      it('no longer has the Bootstrap navbar, dropdown or offline banner', () => {
        expect(html).not.toContain('navbar')
        expect(html).not.toContain('dropdown')
        expect(html).not.toContain('offline-banner')
      })

      it('carries no hard-coded edition label', () => {
        expect(html).not.toMatch(/Édition 20\d\d/)
      })
    })
  }
})

describe('fixed elements anchored to the bottom clear the phone bottom nav', () => {
  it('the Fest « Inscrire une personne » card carries ds-clear-bottom-nav', () => {
    const fixedBottom = read('fest.html').match(/<[^>]*\bposition-fixed\b[^>]*\bbottom-0\b[^>]*>/g) ?? []
    expect(fixedBottom).toHaveLength(1)
    expect(fixedBottom[0]).toMatch(/class="[^"]*\bds-clear-bottom-nav\b/)
  })

  for (const page of PAGES) {
    it(`${page}: every position-fixed bottom-0 element carries ds-clear-bottom-nav`, () => {
      for (const tag of read(page).match(/<[^>]*\bposition-fixed\b[^>]*\bbottom-0\b[^>]*>/g) ?? []) {
        expect(tag).toContain('ds-clear-bottom-nav')
      }
    })
  }
})

describe('page modules', () => {
  for (const module of ['src/crew/crew.ts', 'src/fest/fest.ts']) {
    it(`${module} no longer drives the offline banner and hands the connection to the shell`, () => {
      const source = read(module)
      expect(source).not.toContain('offline-banner')
      expect(source).toMatch(/\.connection = ws/)
    })

    it(`${module} uses the single edition constant`, () => {
      expect(read(module)).toMatch(/import \{ CURRENT_EDITION \} from '[./]+shared\/edition'/)
    })
  }
})

describe('single edition constant', () => {
  it('no production file under src/ hard-codes edition-2024', () => {
    const offenders = sourceFiles('src').filter(file => read(file).includes('edition-2024'))
    expect(offenders).toEqual([])
  })
})
