import { beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import axe from 'axe-core'
import { renderCatalogue } from './catalogue'
import { tokens } from '../tokens/tokens'
import { initTheme } from '../index'
import type { ThemeStore } from '../theme/ThemeStore'

const colourTokens = Object.keys(tokens.themes.normal).filter(k => k.startsWith('color-'))

function mount(): HTMLElement {
  document.body.innerHTML = '<main></main>'
  const main = document.querySelector('main') as HTMLElement
  renderCatalogue(main)
  return main
}

describe('catalogue', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    delete document.documentElement.dataset.theme
  })

  it('has no axe violations', async () => {
    mount()
    const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.violations.map(v => v.id)).toEqual([])
  })

  it('shows every colour token as a labelled swatch', () => {
    mount()
    const swatches = document.querySelectorAll('[data-token]')
    expect(swatches).toHaveLength(colourTokens.length)
    const first = swatches[0] as HTMLElement
    expect(first.textContent).toContain(first.dataset.token)
    expect(first.textContent).toContain(tokens.themes.normal['color-bg'])
  })

  it('has a labelled theme selector that applies and saves the preference', () => {
    const saved: string[] = []
    const store: ThemeStore = { load: () => 'auto', save: p => { saved.push(p) } }
    document.body.innerHTML = '<main></main>'
    renderCatalogue(document.querySelector('main') as HTMLElement, store)
    const select = document.querySelector('select') as HTMLSelectElement
    expect(select.labels?.[0].textContent).toBe('Thème')
    expect([...select.options].map(o => o.textContent)).toEqual(['Auto', 'Normal', 'Fort contraste'])
    select.value = 'contrast'
    select.dispatchEvent(new Event('change'))
    expect(document.documentElement.dataset.theme).toBe('contrast')
    expect(saved).toEqual(['contrast'])
  })

  it('selector reflects the stored preference', () => {
    document.body.innerHTML = '<main></main>'
    renderCatalogue(document.querySelector('main') as HTMLElement, { load: () => 'contrast', save: () => {} })
    expect((document.querySelector('select') as HTMLSelectElement).value).toBe('contrast')
  })

  it('renders no inline styles', () => {
    mount()
    expect(document.querySelectorAll('[style]')).toHaveLength(0)
  })

  it('has a swatch rule in catalogue.css for every colour token', () => {
    const css = readFileSync('src/design-system/catalogue/catalogue.css', 'utf8')
    const missing = colourTokens.filter(name => !css.includes(`[data-token="${name}"]`))
    expect(missing).toEqual([])
  })

  it('shows every icon with its name plus one labelled example', () => {
    mount()
    const items = document.querySelectorAll('[data-icon]')
    expect(items.length).toBeGreaterThanOrEqual(11)
    for (const item of items) {
      expect(item.textContent).toContain((item as HTMLElement).dataset.icon)
      expect(item.querySelector('svg')).not.toBeNull()
    }
    expect(document.querySelector('ds-icon[label] svg[role="img"]')).not.toBeNull()
  })

  it('gives every icon button an accessible name', () => {
    mount()
    const buttons = document.querySelectorAll('.ds-button--icon')
    expect(buttons.length).toBeGreaterThan(0)
    for (const b of buttons) {
      const named = b.hasAttribute('aria-label') || b.querySelector('ds-icon[label]') !== null
      expect(named).toBe(true)
    }
  })

  it('shows every button variant, a disabled and a block button', () => {
    mount()
    for (const v of ['primary', 'secondary', 'danger', 'ghost', 'icon', 'block']) {
      expect(document.querySelector(`.ds-button--${v}`)).not.toBeNull()
    }
    expect(document.querySelector('.ds-button:disabled')).not.toBeNull()
  })

  it('links every invalid input to an existing field error starting with a warning icon', () => {
    mount()
    const inputs = document.querySelectorAll('.ds-field__input[aria-invalid="true"]')
    expect(inputs.length).toBeGreaterThan(0)
    for (const input of inputs) {
      const ids = (input.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)
      const error = ids.map(id => document.getElementById(id)).find(e => e?.classList.contains('ds-field__error'))
      expect(error).toBeTruthy()
      expect(error?.firstElementChild?.matches('ds-icon[name="warning"]')).toBe(true)
    }
  })

  it('makes every field error container a live region (spec 4.9: errors announced)', () => {
    mount()
    const errors = document.querySelectorAll('.ds-field__error')
    expect(errors.length).toBeGreaterThan(0)
    for (const error of errors) {
      const live = error.getAttribute('aria-live')
      expect(live === 'polite' || live === 'assertive' || error.getAttribute('role') === 'alert').toBe(true)
    }
  })

  it('gives every field an always-present error container linked by aria-describedby', () => {
    mount()
    const fields = document.querySelectorAll('.ds-field')
    expect(fields.length).toBeGreaterThan(0)
    for (const field of fields) {
      const errors = field.querySelectorAll('.ds-field__error')
      expect(errors).toHaveLength(1)
      const input = field.querySelector('.ds-field__input')!
      const ids = (input.getAttribute('aria-describedby') ?? '').split(' ')
      expect(ids).toContain(errors[0].id)
      expect(input.getAttribute('aria-invalid') === 'true').toBe(errors[0].textContent !== '')
    }
  })

  it('fills and clears the error text in place in the validation demo', () => {
    mount()
    const input = document.querySelector<HTMLInputElement>('#ds-field-live')!
    const error = document.getElementById('ds-field-live-error')!
    const check = document.querySelector<HTMLButtonElement>('[data-demo="field-check"]')!
    expect(error.textContent).toBe('')
    check.click()
    expect(document.getElementById('ds-field-live-error')).toBe(error)
    expect(error.textContent).toContain('5 chiffres')
    expect(error.firstElementChild?.matches('ds-icon[name="warning"]')).toBe(true)
    expect(input.getAttribute('aria-invalid')).toBe('true')
    input.value = '69001'
    check.click()
    expect(error.textContent).toBe('')
    expect(input.hasAttribute('aria-invalid')).toBe(false)
  })

  it('has unique ids in the catalogue', () => {
    mount()
    const ids = [...document.querySelectorAll('[id]')].map(e => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('has a Navigation section with an app bar and a bottom navigation', () => {
    mount()
    const heading = document.getElementById('ds-navigation')
    expect(heading?.textContent).toBe('Navigation')
    const bar = document.querySelector('header.ds-app-bar')!
    expect(bar.querySelector('.ds-app-bar__brand')?.textContent).toBe('Ludinator')
    expect(bar.querySelector('nav.ds-nav.ds-app-bar__nav')?.getAttribute('aria-label')).toBe('Modules')
    expect([...bar.querySelectorAll('.ds-nav__link')].map(l => l.textContent?.trim())).toEqual(['Crew', 'Fest'])
    expect(bar.querySelector('.ds-app-bar__meta')?.textContent).toContain('Édition 2026')
    const offline = bar.querySelector('.ds-app-bar__meta ds-status[tone="warning"]')!
    expect(offline.textContent).toContain('Hors ligne')
    expect(offline.querySelector('ds-icon[name="wifi-slash"]')).not.toBeNull()
    expect(bar.querySelector('.ds-app-bar__actions ds-icon[name="user-circle"][label="Moi"]')).not.toBeNull()
    const bottom = document.querySelector('nav.ds-bottom-nav')!
    expect(bottom.getAttribute('aria-label')).toBe('Navigation principale')
    expect([...bottom.querySelectorAll('.ds-bottom-nav__item')].map(i => i.textContent?.trim())).toEqual(['Crew', 'Fest', 'Moi'])
  })

  it('gives every navigation link and bottom-nav item an accessible name', () => {
    mount()
    const items = document.querySelectorAll('.ds-nav__link, .ds-bottom-nav__item')
    expect(items).toHaveLength(5)
    for (const item of items) {
      const name = item.getAttribute('aria-label') ?? item.textContent?.trim() ?? ''
      expect(name).not.toBe('')
    }
  })

  it('marks exactly one current page per demo navigation', () => {
    mount()
    const navs = document.querySelectorAll('nav.ds-nav, nav.ds-bottom-nav')
    expect(navs).toHaveLength(2)
    for (const nav of navs) expect(nav.querySelectorAll('[aria-current="page"]')).toHaveLength(1)
  })

  it('nav.css styles the current page, hides tabs under 40rem and reserves room for the fixed bottom bar', () => {
    const css = readFileSync('src/design-system/components/nav.css', 'utf8')
    expect(css).toContain('aria-current')
    expect(css).toContain('40rem')
    expect(css).toContain('padding-block-end')
    expect(css).toContain('var(--z-overlay)')
    expect(css).toMatch(/body:has\(\.ds-bottom-nav\)\s*\{[^}]*padding-block-end:\s*var\(--bottom-nav-height\)/)
    expect(css).toMatch(/\[aria-current="page"\][^{]*\{[^}]*var\(--space-1\)/)
  })

  it('initTheme applies the stored preference', () => {
    initTheme({ load: () => 'normal', save: () => {} })
    expect(document.documentElement.dataset.theme).toBe('normal')
  })
})
