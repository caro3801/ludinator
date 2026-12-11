import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

// Scope: src/server/** only. The client side (src/admin) has its own guard in
// src/admin/ui/AdminPanel.test.ts.
const FORBIDDEN = ['admin' + '_password', 'Admin' + 'Login', 'Setup' + 'Admin', 'validate' + 'Password']

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : [path]
  })
}

describe('admin password removal (server)', () => {
  it('no server source mentions the admin password flow', () => {
    const offenders = files(__dirname)
      .filter(f => f.endsWith('.ts') && !f.endsWith('noAdminPassword.guard.test.ts'))
      .filter(f => FORBIDDEN.some(w => readFileSync(f, 'utf8').includes(w)))
    expect(offenders).toEqual([])
  })
})
