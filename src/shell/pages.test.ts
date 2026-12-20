import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const PAGES = ['index.html', 'fest.html', 'admin.html']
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
    it(`${module} no longer drives the offline banner`, () => {
      expect(read(module)).not.toContain('offline-banner')
    })

    it(`${module} starts through startApp (which hands the connection to the shell) and creates no WsClient`, () => {
      const source = read(module)
      expect(source).toMatch(/import \{ startApp\b[^}]*\} from '[./]+shell\/bootstrap'/)
      expect(source).toMatch(/const app = await startApp\(\)/)
      expect(source).not.toContain('new WsClient')
      expect(source).not.toMatch(/\.connection = ws/)
    })
  }
})

describe('single edition constant', () => {
  it('no production file under src/ hard-codes edition-2024', () => {
    const offenders = sourceFiles('src').filter(file => read(file).includes('edition-2024'))
    expect(offenders).toEqual([])
  })
})

describe('Crew edition is a mode of /, not a separate page', () => {
  it('update.html is gone', () => {
    expect(existsSync('update.html')).toBe(false)
  })

  it('neither the Vite build nor the Docker image refers to update.html', () => {
    expect(read('vite.config.ts')).not.toContain('update')
    expect(read('Dockerfile')).not.toContain('update.html')
  })

  it('crew.ts derives read-only from the role, not from the URL', () => {
    const source = read('src/crew/crew.ts') + read('src/crew/wireCrew.ts')
    expect(source).toContain("screen.readonly = user.role !== 'admin'")
    expect(source).not.toContain('window.location.pathname')
  })
})

describe('fest.html is the design-system Fest screen', () => {
  // Text checks: this file also runs under the root `bun test`, which has no DOM.
  const html = read('fest.html')

  it('has a design-system <main class="ds-page"> holding <fest-screen>', () => {
    expect(html).toMatch(/<main class="ds-page">\s*<fest-screen><\/fest-screen>\s*<\/main>/)
  })

  it('has no Bootstrap tabs, fixed card, style attribute, alert or role gate', () => {
    expect(html).not.toContain('data-bs-toggle')
    expect(html).not.toContain('position-fixed')
    expect(html).not.toMatch(/\sstyle=/)
    expect(html).not.toContain('fest-alert')
    expect(html).not.toContain('data-requires-role')
  })

  it('no longer loads Bootstrap (CSS or JS)', () => {
    expect(html.toLowerCase()).not.toContain('bootstrap')
  })
})

describe('admin.html', () => {
  const html = read('admin.html')

  it('no longer loads Bootstrap (CSS or JS)', () => {
    expect(html.toLowerCase()).not.toContain('bootstrap')
  })

  it('has a design-system <main class="ds-page"> holding <admin-panel>, and no style attribute', () => {
    expect(html).toMatch(/<main class="ds-page">\s*<admin-panel><\/admin-panel>\s*<\/main>/)
    expect(html).not.toMatch(/\sstyle=/)
  })

  it('loads the admin page entry instead of the panel module', () => {
    expect(html).toContain('<script type="module" src="/src/admin/admin.ts"></script>')
    expect(html).not.toContain('AdminPanel.ts')
  })

  it('src/admin/admin.ts starts through startApp', () => {
    const source = read('src/admin/admin.ts')
    expect(source).toMatch(/import \{ startApp\b[^}]*\} from '[./]+shell\/bootstrap'/)
    expect(source).toMatch(/await startApp\(\)/)
    expect(source).not.toContain('new WsClient')
  })
})

describe('index.html (Crew) is Bootstrap-free', () => {
  const html = read('index.html')

  it('references neither bootstrap nor tab-pane', () => {
    expect(html.toLowerCase()).not.toContain('bootstrap')
    expect(html).not.toContain('tab-pane')
  })
})

describe('the old Bootstrap Crew screens are gone', () => {
  const DELETED = [
    'crew-volunteer-form', 'crew-volunteer-list', 'crew-edit-volunteer-name-form', 'crew-post-form',
    'crew-post-list', 'crew-add-slot-form', 'crew-edit-slot-form', 'crew-edit-post-name-form',
    'crew-copy-slots-form', 'crew-assign-form', 'crew-planning-view', 'crew-calendar-view',
    'crew-schedule-view', 'crew-volunteer-planning-view',
  ]

  it('lists the 14 deleted elements', () => {
    expect(new Set(DELETED).size).toBe(14)
  })

  it('no file under src (tests included) references them', () => {
    const all = (dir: string): string[] => readdirSync(dir).flatMap(name => {
      const path = join(dir, name)
      return statSync(path).isDirectory() ? all(path) : [path]
    })
    const offenders = all('src')
      .filter(file => file !== 'src/shell/pages.test.ts')
      .flatMap(file => DELETED.filter(name => read(file).includes(name)).map(name => `${file}: ${name}`))
    expect(offenders).toEqual([])
  })
})

describe('no Bootstrap nor Chart.js left in the app', () => {
  // `src/shell/bootstrap.ts` is the app start-up module: its name is unrelated to the
  // Bootstrap library, so the checks target pages, dependencies and imports, not the word.
  const ROOT_PAGES = readdirSync('.').filter(name => name.endsWith('.html'))
  const allFiles = (dir: string): string[] => readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? allFiles(path) : [path]
  })
  const srcFiles = allFiles('src').filter(file => file !== 'src/shell/pages.test.ts')

  it('checks every root page, the design-system catalogue included', () => {
    expect(ROOT_PAGES).toEqual(expect.arrayContaining(['index.html', 'fest.html', 'admin.html', 'design-system.html']))
  })

  for (const page of ROOT_PAGES) {
    it(`${page} references no Bootstrap`, () => {
      expect(read(page).toLowerCase()).not.toContain('bootstrap')
    })
  }

  it('package.json no longer depends on chart.js', () => {
    expect(read('package.json')).not.toContain('chart.js')
  })

  it('no file under src imports or mocks chart.js', () => {
    const offenders = srcFiles.filter(file => /['"]chart\.js(\/[^'"]*)?['"]/.test(read(file)))
    expect(offenders).toEqual([])
  })

  it('the legacy attendance chart, its helpers and the unused escapeHtml are deleted', () => {
    const gone = [
      'src/fest/adapters/ui/FestAttendanceChart.ts', 'src/fest/adapters/ui/bucketBatches.ts',
      'src/fest/wireLegacyAttendance.ts', 'src/shared/escapeHtml.ts',
    ]
    expect(gone.filter(file => existsSync(file))).toEqual([])
  })

  it('no file under src points to the Bootstrap CDN or stylesheet', () => {
    const offenders = srcFiles.filter(file => /npm\/bootstrap@|bootstrap(\.min)?\.css/i.test(read(file)))
    expect(offenders).toEqual([])
  })
})
