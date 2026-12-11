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

  // crew.ts only wires the planning screen: the edition comes from the shell and the server state.
  it('src/fest/fest.ts uses the single edition constant', () => {
    expect(read('src/fest/fest.ts')).toMatch(/import \{ CURRENT_EDITION \} from '[./]+shared\/edition'/)
  })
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

describe('fest.html hides its configuration zones from staff', () => {
  // Text checks: this file also runs under the root `bun test`, which has no DOM.
  const html = read('fest.html')

  it('the « Créer une activité » card is admin only (its column carries the gate)', () => {
    expect(html).toMatch(/<div class="col-md-4" data-requires-role="admin">\s*<div class="card">\s*<div class="card-header">Créer une activité<\/div>\s*<div class="card-body">\s*<fest-activity-form>/)
  })

  it('the « Créneaux » tab and its panel are admin only', () => {
    expect(html).toMatch(/<li class="nav-item" data-requires-role="admin">\s*<button[^>]*data-bs-target="#tab-slots"[^>]*>Créneaux<\/button>/)
    expect(html).toMatch(/<div id="tab-slots" class="tab-pane fade" data-requires-role="admin">/)
  })

  it('nothing else is gated: entries, the activity list and the programme stay visible to staff', () => {
    expect(html.match(/data-requires-role=/g) ?? []).toHaveLength(3)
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
