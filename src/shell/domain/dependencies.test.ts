import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const DOMAIN = 'src/shell/domain'

describe('shell domain', () => {
  it('depends on nothing outside the domain (no port, adapter or technical import)', () => {
    const sources = readdirSync(DOMAIN).filter(f => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    expect(sources.length).toBeGreaterThan(0)
    for (const file of sources) {
      const imports = [...readFileSync(join(DOMAIN, file), 'utf8').matchAll(/from\s+'([^']+)'/g)].map(m => m[1])
      for (const path of imports) expect(path, `${file} imports ${path}`).toMatch(/^\.\/[^/]+$/)
    }
  })
})
