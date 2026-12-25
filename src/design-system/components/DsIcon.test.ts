import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import './DsIcon'
import { ICONS } from './icons'
import type { IconName } from './icons'

const root = resolve(__dirname, '../../..')

function make(attrs: Record<string, string>): HTMLElement {
  const icon = document.createElement('ds-icon')
  for (const [k, v] of Object.entries(attrs)) icon.setAttribute(k, v)
  document.body.append(icon)
  return icon
}

describe('ds-icon', () => {
  let warn: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    document.body.innerHTML = ''
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => warn.mockRestore())

  it('renders an accessible image when labelled', () => {
    const svg = make({ name: 'trash', label: 'Supprimer' }).querySelector('svg')
    expect(svg?.getAttribute('role')).toBe('img')
    expect(svg?.getAttribute('aria-label')).toBe('Supprimer')
    expect(svg?.getAttribute('focusable')).toBe('false')
    expect(svg?.hasAttribute('aria-hidden')).toBe(false)
  })

  it('is hidden from assistive tech without label', () => {
    const svg = make({ name: 'plus' }).querySelector('svg')
    expect(svg?.getAttribute('aria-hidden')).toBe('true')
    expect(svg?.hasAttribute('role')).toBe(false)
  })

  it('renders nothing and warns once for an unknown name', () => {
    const icon = make({ name: 'nope' })
    expect(icon.querySelector('svg')).toBeNull()
    icon.setAttribute('label', 'x')
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0].join(' ')).toContain('nope')
  })

  it('re-renders when name or label changes', () => {
    const icon = make({ name: 'plus' })
    const before = icon.innerHTML
    icon.setAttribute('name', 'minus')
    expect(icon.innerHTML).not.toBe(before)
    icon.setAttribute('label', 'Retirer')
    expect(icon.querySelector('svg')?.getAttribute('aria-label')).toBe('Retirer')
  })

  it('provides an svg using currentColor for every icon name', () => {
    const names = Object.keys(ICONS) as IconName[]
    expect(names).toHaveLength(18)
    for (const name of names) {
      expect(ICONS[name]).toContain('<svg')
      expect(ICONS[name]).toContain('currentColor')
    }
  })

  it.each(['users', 'ticket', 'user-circle', 'wifi-slash', 'info'])('renders an svg for %s', name => {
    expect(make({ name }).querySelector('svg')).not.toBeNull()
  })

  it('offers the Discord and Google logos', () => {
    const pathsOf = (markup: string) => [...markup.matchAll(/<path[^>]* d="([^"]+)"/g)].map(m => m[1])
    for (const [name, file] of [['discord', 'discord-logo'], ['google', 'google-logo']]) {
      const source = readFileSync(join(root, `node_modules/@phosphor-icons/core/assets/regular/${file}.svg`), 'utf8')
      const svg = make({ name }).querySelector('svg')
      expect(svg).not.toBeNull()
      expect(pathsOf(svg!.outerHTML)).toEqual(pathsOf(source))
      expect(pathsOf(source).length).toBeGreaterThan(0)
    }
  })
})
