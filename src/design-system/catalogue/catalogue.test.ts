import { beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import axe from 'axe-core'
import { renderCatalogue } from './catalogue'
import { tokens } from '../tokens/tokens'
import { initTheme } from '../index'
import type { ThemeStore } from '../theme/ThemeStore'

// axe over the full catalogue is slow under parallel load (default 5 s is too tight).
const AXE_TIMEOUT_MS = 20_000

const colourTokens = Object.keys(tokens.themes.normal).filter(k => k.startsWith('color-'))

/** Text inside the `{ … }` block that follows `prelude` (balanced braces). */
function cssBlock(css: string, prelude: string): string {
  const start = css.indexOf(prelude)
  if (start < 0) return ''
  const open = css.indexOf('{', start)
  let depth = 0
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++
    else if (css[i] === '}' && --depth === 0) return css.slice(open + 1, i)
  }
  return ''
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** A rule whose selector list contains exactly `selector` (as one item) and whose body matches `declaration`. */
function ruleSetting(selector: string, declaration: string): RegExp {
  return new RegExp(`(?:^|[,}\\s])${escapeRe(selector)}\\s*(?:,[^{]*)?\\{[^}]*${declaration}`)
}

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
  }, AXE_TIMEOUT_MS)

  it('is laid out with its own layout bricks', () => {
    const root = mount()
    expect(root.classList).toContain('ds-sections')
    const sections = document.querySelectorAll('section.ds-cat-section')
    expect(sections.length).toBeGreaterThan(0)
    for (const section of sections) {
      expect(section.classList).toContain('ds-section')
      expect([...section.children].map(c => c.matches('h2') ? 'h2' : c.className)).toEqual(['h2', 'ds-stack'])
    }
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

  it('shows that a message replaces the « Annuler » toast at once by default', () => {
    const main = mount()
    const toastSection = main.querySelector('[aria-labelledby="ds-toasts"]')!
    const trigger = (label: string) => [...toastSection.querySelectorAll('button')].find(b => b.textContent === label)!
    trigger('Supprimer le poste (démo)').click()
    trigger('Afficher un message (démo)').click()
    const region = toastSection.querySelector('.ds-toaster__region')!
    expect(region.textContent).toContain('Action refusée')
    expect(region.textContent).not.toContain('Poste « Bar » supprimé')
    expect(toastSection.textContent).toContain('Suppression confirmée')
  })

  it('shows that a late refusal (waitForAction) waits for the « Annuler » toast instead of replacing it', () => {
    const main = mount()
    const toastSection = main.querySelector('[aria-labelledby="ds-toasts"]')!
    const trigger = (label: string) => [...toastSection.querySelectorAll('button')].find(b => b.textContent === label)!
    trigger('Supprimer le poste (démo)').click()
    trigger('Refus arrivé plus tard (démo)').click()
    const region = toastSection.querySelector('.ds-toaster__region')!
    expect(region.textContent).toContain('Poste « Bar » supprimé')
    expect(region.textContent).not.toContain('Saisie refusée')
    expect(toastSection.textContent).not.toContain('Suppression confirmée')
    region.querySelector<HTMLButtonElement>('.ds-toast__action')!.click()
    expect(region.textContent).toContain('Saisie refusée')
    expect(toastSection.textContent).toContain('Suppression annulée')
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

  it('has a Liste déroulante section with a labelled select styled as a field', () => {
    mount()
    expect(document.getElementById('ds-selects')?.textContent).toBe('Liste déroulante')
    const select = document.querySelector<HTMLSelectElement>('select.ds-field__input')!
    expect(select).not.toBeNull()
    expect(select.labels?.[0].textContent).toBe('Rôle')
    expect(select.options.length).toBeGreaterThan(1)
    expect(select.closest('.ds-field')?.querySelector('.ds-field__error[aria-live]')).not.toBeNull()
  })

  it('draws the select arrow in field.css with tokens only', () => {
    const css = readFileSync('src/design-system/components/field.css', 'utf8')
    const rule = cssBlock(css, 'select.ds-field__input')
    expect(rule).toContain('appearance: none')
    expect(rule).toMatch(/background-image:[^;]*var\(--color-text\)/)
    expect(rule).toContain('padding-right')
    expect(rule).not.toContain('padding-inline-end')
  })

  it('points the select arrow down: wedge apex at bottom centre, spanning -45deg to +45deg', () => {
    const css = readFileSync('src/design-system/components/field.css', 'utf8')
    expect(cssBlock(css, 'select.ds-field__input')).toContain('conic-gradient(from 315deg at 50% 100%, var(--color-text) 90deg, transparent 0)')
  })

  it('keeps the native select rendering in forced-colors mode', () => {
    const css = readFileSync('src/design-system/components/field.css', 'utf8')
    const media = cssBlock(css, '@media (forced-colors: active)')
    expect(media).toMatch(/select\.ds-field__input\s*\{[^}]*appearance: auto/)
    expect(media).toMatch(/select\.ds-field__input\s*\{[^}]*background-image: none/)
  })

  it('has a Puce de filtre section: joined days, and a warning chip with its count, off and on, without icons', () => {
    mount()
    expect(document.getElementById('ds-chips')?.textContent).toBe('Puce de filtre')
    const s = document.querySelector('section[aria-labelledby="ds-chips"]')!
    const days = s.querySelector('.ds-chips.ds-chips--joined[role="group"][aria-label="Jours"]')!
    const pressed = (root: ParentNode) => [...root.querySelectorAll<HTMLButtonElement>('button.ds-chip')].map(c => c.getAttribute('aria-pressed'))
    expect(pressed(days)).toEqual(['false', 'true', 'false'])
    const todo = s.querySelector('.ds-chips[role="group"][aria-label="Filtres"]')!
    expect(pressed(todo)).toEqual(['false', 'true'])
    for (const c of todo.querySelectorAll('.ds-chip--warning')) {
      expect(c.querySelector('.ds-chip__count')!.textContent).toBe('3')
      expect(c.textContent).toBe('À compléter 3')
    }
    for (const c of s.querySelectorAll<HTMLButtonElement>('.ds-chip')) expect(c.type).toBe('button')
    expect(s.querySelector('.ds-chip ds-icon')).toBeNull()
  })

  it('has a Menu section: one with the first choice, one with another, marked active', () => {
    mount()
    expect(document.getElementById('ds-menus')?.textContent).toBe('Menu')
    const menus = [...document.querySelectorAll('section[aria-labelledby="ds-menus"] ds-menu')]
    expect(menus.map(m => m.hasAttribute('data-active'))).toEqual([false, true])
    for (const m of menus) expect(m.querySelector('button')!.getAttribute('aria-label')).toMatch(/^Trier par : /)
  })

  it('menu.css: square button, bar when active, list over the page that never gets wider than the screen', () => {
    const css = readFileSync('src/design-system/components/menu.css', 'utf8')
    expect(css).toMatch(ruleSetting('.ds-menu__button', 'min-inline-size:\\s*var\\(--target-min\\)'))
    expect(css).toMatch(ruleSetting('.ds-menu__button', 'min-block-size:\\s*var\\(--target-min\\)'))
    expect(css).toMatch(ruleSetting('ds-menu[data-active] > .ds-menu__button', 'linear-gradient'))
    expect(css).toMatch(ruleSetting('.ds-menu__panel', 'z-index:\\s*var\\(--z-overlay\\)'))
    expect(css).toMatch(ruleSetting('.ds-menu__panel', 'inset-inline-end:\\s*0'))
    expect(css).toMatch(ruleSetting('ds-menu[data-align="start"] > .ds-menu__panel', 'inset-inline:\\s*0 auto'))
    expect(css).toMatch(ruleSetting('.ds-menu__panel', 'max-inline-size:\\s*calc\\(100vw - 2 \\* var\\(--space-4\\)\\)'))
    expect(css).toMatch(ruleSetting('.ds-menu__item', 'min-block-size:\\s*var\\(--target-min\\)'))
    expect(css).toMatch(ruleSetting('.ds-menu__item[aria-checked="true"]', 'font-weight:\\s*var\\(--font-weight-bold\\)'))
    expect(cssBlock(css, '@media (forced-colors: active)')).toMatch(/ds-menu\[data-active\] > \.ds-menu__button\s*\{[^}]*border-block-end/)
    expect(readFileSync('src/design-system/index.css', 'utf8')).toContain('./components/menu.css')
  })

  it('search.css: the icon sits in the field and lets clicks through, the hint text is readable', () => {
    const css = readFileSync('src/design-system/components/search.css', 'utf8')
    expect(css).toMatch(ruleSetting('.ds-search > ds-icon', 'pointer-events:\\s*none'))
    expect(css).toMatch(ruleSetting('.ds-search > .ds-field__input::placeholder', 'color:\\s*var\\(--color-text-muted\\)'))
    expect(css).toMatch(ruleSetting('.ds-search > .ds-field__input::placeholder', 'opacity:\\s*1'))
    expect(readFileSync('src/design-system/index.css', 'utf8')).toContain('./components/search.css')
  })

  it('has a Section repliable section: details > summary with a chevron icon', () => {
    mount()
    expect(document.getElementById('ds-disclosures')?.textContent).toBe('Section repliable')
    const d = document.querySelector('details.ds-disclosure')!
    const summary = d.querySelector(':scope > summary.ds-disclosure__summary')!
    expect(summary.querySelector('ds-icon[name="chevron-down"]')).not.toBeNull()
    expect(summary.textContent?.trim()).not.toBe('')
    expect(d.children.length).toBeGreaterThan(1)
  })

  it('has a Zone de texte section: a labelled textarea styled as a field with its error container', () => {
    mount()
    expect(document.getElementById('ds-textareas')?.textContent).toBe('Zone de texte')
    const area = document.querySelector<HTMLTextAreaElement>('textarea.ds-field__input')!
    expect(area.labels?.[0].textContent).toBeTruthy()
    expect(area.closest('.ds-field')?.querySelector('.ds-field__error[aria-live]')).not.toBeNull()
  })

  it('chip.css: 44px target, pressed told by weight and a bar as well as colour, warning variant, imported by index.css', () => {
    const css = readFileSync('src/design-system/components/chip.css', 'utf8')
    expect(css).toMatch(ruleSetting('.ds-chip', 'min-block-size:\\s*var\\(--target-min\\)'))
    const pressed = '.ds-chip[aria-pressed="true"]'
    expect(css).toMatch(ruleSetting(pressed, 'font-weight:\\s*var\\(--font-weight-bold\\)'))
    expect(css).toMatch(ruleSetting(pressed, 'color:\\s*var\\(--color-accent-subtle-text\\)'))
    expect(css).toMatch(ruleSetting(pressed, 'background-color:\\s*var\\(--color-accent-subtle\\)'))
    expect(css).toMatch(ruleSetting(pressed, 'background-image:\\s*linear-gradient'))
    // A finger leaves its hover behind: a chip just turned off would still look on.
    expect(cssBlock(css, '@media (hover: hover)')).toContain('.ds-chip:hover')
    expect(css.match(/\.ds-chip:hover/g)).toHaveLength(1)
    // The block hugs its days, also alone in a stack.
    expect(css).toMatch(ruleSetting('.ds-chips--joined', 'inline-size:\\s*fit-content'))
    expect(css).toMatch(ruleSetting('.ds-chips--joined', 'max-inline-size:\\s*100%'))
    const todo = '.ds-chip--warning[aria-pressed="true"]'
    expect(css).toMatch(ruleSetting(todo, 'background-color:\\s*var\\(--color-warning-bg\\)'))
    expect(css).toMatch(ruleSetting(todo, 'color:\\s*var\\(--color-warning-text\\)'))
    expect(cssBlock(css, '@media (forced-colors: active)')).toMatch(/\.ds-chip\[aria-pressed="true"\]\s*\{[^}]*border-block-end/)
    expect(css).toMatch(/:root\[data-theme="contrast"\] \.ds-chip\[aria-pressed="true"\] \{ text-decoration: underline; \}/)
    expect(css).toMatch(ruleSetting('.ds-chips', 'flex-wrap:\\s*wrap'))
    expect(readFileSync('src/design-system/index.css', 'utf8')).toContain('./components/chip.css')
  })

  it('disclosure.css: hides the native marker, rotates the chevron when open, min target, imported by index.css', () => {
    const css = readFileSync('src/design-system/components/disclosure.css', 'utf8')
    expect(css).toMatch(ruleSetting('.ds-disclosure__summary', 'min-block-size:\\s*var\\(--target-min\\)'))
    expect(css).toMatch(ruleSetting('.ds-disclosure__summary', 'list-style:\\s*none'))
    expect(css).toContain('::-webkit-details-marker')
    expect(css).toMatch(/\.ds-disclosure\[open\][^{]*ds-icon[^{]*\{[^}]*rotate/)
    expect(readFileSync('src/design-system/index.css', 'utf8')).toContain('./components/disclosure.css')
  })

  it('field.css: a textarea has a 6-line minimum height', () => {
    const css = readFileSync('src/design-system/components/field.css', 'utf8')
    expect(css).toMatch(ruleSetting('textarea.ds-field__input', 'min-block-size:\\s*calc\\(6 \\* 1lh\\)'))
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
    const offline = bar.querySelector('.ds-app-bar__meta > [role="status"] > ds-status[tone="warning"]')!
    expect(offline.textContent).toContain('Hors ligne')
    // The badge carries only its own tone icon (no second, competing icon).
    expect([...offline.querySelectorAll('ds-icon')].map(i => i.getAttribute('name'))).toEqual(['warning'])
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

  it('under 40rem with a bottom bar, lifts toasts above it and hides the app-bar actions (Moi is in the bottom bar)', () => {
    const phone = cssBlock(readFileSync('src/design-system/components/nav.css', 'utf8'), '@media (max-width: 40rem)')
    expect(phone).toMatch(/body:has\(\.ds-bottom-nav\) \.ds-toaster__region\s*\{[^}]*inset-block-end:\s*calc\(var\(--bottom-nav-height\) \+ var\(--space-4\)\)/)
    expect(phone).toMatch(/body:has\(\.ds-bottom-nav\) \.ds-app-bar__actions\s*\{[^}]*display:\s*none/)
  })

  it('under 40rem with a bottom bar, lifts any .ds-clear-bottom-nav fixed element above it (wins over Bootstrap .bottom-0 !important)', () => {
    const phone = cssBlock(readFileSync('src/design-system/components/nav.css', 'utf8'), '@media (max-width: 40rem)')
    expect(phone).toMatch(/body:has\(\.ds-bottom-nav\) \.ds-clear-bottom-nav\s*\{[^}]*inset-block-end:\s*calc\(var\(--bottom-nav-height\) \+ var\(--space-4\)\)\s*!important/)
  })

  it('under 40rem with a bottom bar, stops focus and scrollIntoView above it (scroll padding on the root scroller, WCAG 2.4.11)', () => {
    const phone = cssBlock(readFileSync('src/design-system/components/nav.css', 'utf8'), '@media (max-width: 40rem)')
    expect(phone).toMatch(/html:has\(\.ds-bottom-nav\)\s*\{[^}]*scroll-padding-block-end:\s*calc\(var\(--bottom-nav-height\) \+ var\(--space-4\)\)/)
  })

  it('lets the bottom bar grow with enlarged text (min-block-size, never a fixed block-size)', () => {
    const bottom = cssBlock(readFileSync('src/design-system/components/nav.css', 'utf8'), '.ds-bottom-nav {')
    expect(bottom).toMatch(/min-block-size:\s*var\(--bottom-nav-height\)/)
    expect(bottom).not.toMatch(/(^|[\s;])block-size:/)
  })

  it('keeps the app bar (and its connection status) on screen while scrolling, opaque, above page content, and clears focus under it', () => {
    const css = readFileSync('src/design-system/components/app-bar.css', 'utf8')
    const bar = cssBlock(css, '.ds-app-bar {')
    expect(bar).toMatch(/position:\s*sticky/)
    expect(bar).toMatch(/inset-block-start:\s*0/)
    expect(bar).toMatch(/z-index:\s*var\(--z-overlay\)/)
    expect(bar).toMatch(/background:\s*var\(--color-surface\)/)
    expect(bar).toMatch(/min-block-size:\s*var\(--app-bar-height\)/)
    expect(css).toMatch(/html:has\(\.ds-app-bar\)\s*\{[^}]*scroll-padding-block-start:\s*var\(--app-bar-height\)/)
    // A wrapper (e.g. <app-shell>) must not box the bar, or it would stick only inside that wrapper.
    expect(css).toMatch(/\.ds-app-bar-host\s*\{[^}]*display:\s*contents/)
    // The catalogue demo stays in flow.
    const cat = readFileSync('src/design-system/catalogue/catalogue.css', 'utf8')
    expect(cat).toMatch(/\.ds-cat-section \.ds-app-bar\s*\{[^}]*position:\s*static/)
  })

  it('in high contrast, only the active navigation link is underlined (overrides the global link underline)', () => {
    const nav = readFileSync('src/design-system/components/nav.css', 'utf8')
    const bar = readFileSync('src/design-system/components/app-bar.css', 'utf8')
    const media = cssBlock(nav, '@media (prefers-contrast: more)')
    const barMedia = cssBlock(bar, '@media (prefers-contrast: more)')
    for (const [css, scope] of [[nav, ':root[data-theme="contrast"]'], [media, ':root:not([data-theme="normal"])']]) {
      for (const cls of ['.ds-nav__link', '.ds-bottom-nav__item']) {
        expect(css).toMatch(ruleSetting(`${scope} ${cls}`, 'text-decoration:\\s*none'))
        expect(css).toMatch(ruleSetting(`${scope} ${cls}[aria-current="page"]`, 'text-decoration:\\s*underline'))
      }
    }
    expect(bar).toMatch(ruleSetting(':root[data-theme="contrast"] .ds-app-bar__brand', 'text-decoration:\\s*none'))
    expect(barMedia).toMatch(ruleSetting(':root:not([data-theme="normal"]) .ds-app-bar__brand', 'text-decoration:\\s*none'))
  })

  it('has a Message section with an info, a warning and a danger notice, each titled by its heading', () => {
    mount()
    expect(document.getElementById('ds-notices')?.textContent).toBe('Message')
    const icons = { info: 'info', warning: 'warning', danger: 'close' }
    for (const [tone, icon] of Object.entries(icons)) {
      const notice = document.querySelector(`section.ds-notice.ds-notice--${tone}`)!
      expect(notice).not.toBeNull()
      const title = document.getElementById(notice.getAttribute('aria-labelledby') ?? '')
      expect(title?.tagName).toBe('H2')
      expect(title?.classList.contains('ds-notice__title')).toBe(true)
      expect(title?.textContent?.trim()).not.toBe('')
      expect(notice.querySelector(':scope > ds-icon.ds-notice__icon')?.getAttribute('name')).toBe(icon)
      expect(notice.querySelector('.ds-notice__body')?.textContent?.trim()).not.toBe('')
    }
    expect(document.querySelector('.ds-notice__actions .ds-button')).not.toBeNull()
  })

  it('shows a notice without icon', () => {
    mount()
    const notice = document.getElementById('ds-notice-no-icon')!.closest('section.ds-notice')!
    expect(notice.querySelector('.ds-notice__icon')).toBeNull()
    expect(notice.querySelector('.ds-notice__body')).not.toBeNull()
    expect(notice.querySelector('.ds-notice__actions .ds-button')).not.toBeNull()
  })

  it('shows the inline confirmation use of a warning notice: title, warning text, danger « Confirmer » then « Annuler »', () => {
    mount()
    const confirmation = document.getElementById('ds-notices')!.closest('section')!
      .querySelector<HTMLElement>('section.ds-notice.ds-notice--warning[aria-describedby]')!
    expect(confirmation).not.toBeNull()
    const title = document.getElementById(confirmation.getAttribute('aria-labelledby') ?? '')!
    expect(title.classList.contains('ds-notice__title')).toBe(true)
    expect(title.tabIndex).toBe(-1)
    expect(document.getElementById(confirmation.getAttribute('aria-describedby') ?? '')?.classList.contains('ds-notice__body')).toBe(true)
    const buttons = [...confirmation.querySelectorAll('.ds-notice__actions button')]
    expect(buttons.map(b => b.className)).toEqual(['ds-button ds-button--danger', 'ds-button ds-button--secondary'])
  })

  it('has a Page section showing .ds-page as a div (not a second <main>)', () => {
    const main = mount()
    expect(document.getElementById('ds-page')?.textContent).toBe('Page')
    const section = document.getElementById('ds-page')!.closest('section')!
    const demo = section.querySelector('.ds-page')!
    expect(demo).not.toBeNull()
    expect(demo.tagName).toBe('DIV')
    expect(demo.textContent?.trim()).not.toBe('')
    expect(document.querySelectorAll('main')).toHaveLength(1)
    expect(main.contains(demo)).toBe(true)
  })

  it('shows the layout bricks: a section with header, toolbar and list, and a field with its button', () => {
    const s = mount().querySelector('section[aria-labelledby="ds-layout"]')!
    expect(s).not.toBeNull()
    for (const selector of [
      '.ds-section > .ds-section__header > .ds-section__heading > h3', '.ds-section__heading > .ds-section__meta',
      '.ds-section__heading > h3 > .ds-section__count',
      '.ds-section__heading + .ds-section__actions button', '.ds-toolbar > .ds-chips--joined',
      '.ds-toolbar > .ds-toolbar__search > .ds-search > ds-icon[name="search"] + input[type="search"]', '.ds-toolbar__search > .ds-search + ds-menu',
      '.ds-section > .ds-list', '.ds-stack', '.ds-actions', '.ds-field > .ds-field__row > button',
    ]) expect(s.querySelector(selector), selector).not.toBeNull()
  })

  it('notice.css header comment matches the doc (blocking state or inline confirmation; a passing message is a toast)', () => {
    const css = readFileSync('src/design-system/components/notice.css', 'utf8')
    const header = css.slice(0, css.indexOf('*/'))
    expect(header).toMatch(/blocking/i)
    expect(header).toMatch(/inline confirmation/i)
    expect(header).toMatch(/toast/i)
  })

  it('notice.css uses the tone colours and is imported by index.css', () => {
    const css = readFileSync('src/design-system/components/notice.css', 'utf8')
    for (const tone of ['info', 'warning', 'danger']) expect(css).toContain(`.ds-notice--${tone}`)
    expect(readFileSync('src/design-system/index.css', 'utf8')).toContain('./components/notice.css')
  })

  it('page.css: .ds-page is a centred, token-padded column capped at --page-max-width, imported by index.css', () => {
    const css = readFileSync('src/design-system/components/page.css', 'utf8')
    expect(css).toMatch(ruleSetting('.ds-page', 'max-inline-size:\\s*var\\(--page-max-width\\)'))
    expect(css).toMatch(ruleSetting('.ds-page', 'margin-inline:\\s*auto'))
    expect(css).toMatch(ruleSetting('.ds-page', 'padding:\\s*var\\(--space-\\d\\)'))
    expect(readFileSync('src/design-system/index.css', 'utf8')).toContain('./components/page.css')
  })

  it('list.css: a static .ds-list__item row (div) gets no pointer or hover, only buttons and links do', () => {
    const css = readFileSync('src/design-system/components/list.css', 'utf8')
    expect(css).not.toMatch(/(?:^|[,}\s])\.ds-list__item:hover/)
    expect(css).toMatch(ruleSetting('button.ds-list__item:hover', 'background'))
    expect(css).toMatch(ruleSetting('a.ds-list__item', 'cursor:\\s*pointer'))
    expect(css).not.toMatch(ruleSetting('.ds-list__item', 'cursor'))
  })

  it('card.css: .ds-card is a token-only surface, imported by the index, shown in the « Carte » section', () => {
    const css = readFileSync('src/design-system/components/card.css', 'utf8')
    expect(css).toMatch(ruleSetting('.ds-card', 'background:\\s*var\\(--color-surface\\)'))
    expect(css).toMatch(ruleSetting('.ds-card', 'border:\\s*var\\(--border-width\\) solid var\\(--color-border\\)'))
    expect(css).toMatch(ruleSetting('.ds-card', 'border-radius:\\s*var\\(--radius-lg\\)'))
    expect(css).toMatch(ruleSetting('.ds-card', 'padding:\\s*var\\(--space-4\\)'))
    expect(css).toMatch(ruleSetting('.ds-card__actions', 'flex-wrap:\\s*wrap'))
    expect(readFileSync('src/design-system/index.css', 'utf8')).toContain('./components/card.css')
    const root = document.createElement('div')
    document.body.append(root)
    renderCatalogue(root)
    expect(root.querySelector('section[aria-labelledby="ds-card"] h2')?.textContent).toBe('Carte')
    expect(root.querySelector('section[aria-labelledby="ds-card"] .ds-card h3')).not.toBeNull()
  })

  it('figures.css: key figures, label above a large tabular token-sized number, imported by the index', () => {
    const css = readFileSync('src/design-system/components/figures.css', 'utf8')
    expect(css).toMatch(ruleSetting('.ds-figures', 'flex-wrap:\\s*wrap'))
    expect(css).toMatch(ruleSetting('.ds-figures__item', 'background:\\s*var\\(--color-surface\\)'))
    expect(css).toMatch(ruleSetting('.ds-figures__item', 'border:\\s*var\\(--border-width\\) solid var\\(--color-border\\)'))
    expect(css).toMatch(ruleSetting('.ds-figures__label', 'color:\\s*var\\(--color-text-muted\\)'))
    expect(css).toMatch(ruleSetting('.ds-figures__value', 'font-size:\\s*var\\(--font-size-2xl\\)'))
    expect(css).toMatch(ruleSetting('.ds-figures__value', 'font-variant-numeric:\\s*tabular-nums'))
    expect(css).toMatch(ruleSetting('.ds-figures__value', 'color:\\s*var\\(--color-text\\)'))
    // A <dd> is indented by default: the brick resets it.
    expect(css).toMatch(ruleSetting('.ds-figures__value', 'margin:\\s*0'))
    expect(readFileSync('src/design-system/index.css', 'utf8')).toContain('./components/figures.css')
  })

  it('has a « Chiffres clés » section: a description list of label/number pairs', () => {
    const root = mount()
    const s = root.querySelector('section[aria-labelledby="ds-figures"]')!
    expect(s.querySelector('h2')?.textContent).toBe('Chiffres clés')
    const items = [...s.querySelectorAll('dl.ds-figures > div.ds-figures__item')]
    expect(items.length).toBe(3)
    for (const item of items) {
      expect(item.querySelector(':scope > dt.ds-figures__label')?.textContent).not.toBe('')
      expect(item.querySelector(':scope > dd.ds-figures__value')?.textContent).toMatch(/^\d+$/)
    }
    expect(items.map(i => i.querySelector('dt')?.textContent)).toEqual(['Total', 'Adultes', 'Enfants'])
  })

  it('list.css: a past row is dimmed with the muted text token, never with opacity (contrast stays checked)', () => {
    const css = readFileSync('src/design-system/components/list.css', 'utf8')
    expect(css).toMatch(ruleSetting('.ds-list__item--past', 'color:\\s*var\\(--color-text-muted\\)'))
    expect(css).not.toMatch(/opacity/)
    const root = document.createElement('div')
    document.body.append(root)
    renderCatalogue(root)
    expect(root.querySelector('.ds-list__item--past')).not.toBeNull()
    // The past state is also written, never told by colour alone.
    expect(root.querySelector('.ds-list__item--past .ds-list__meta')!.textContent).toBe('Terminé')
  })

  it('shows the opening row variant in the « Liste » section', () => {
    const root = document.createElement('div')
    document.body.append(root)
    renderCatalogue(root)
    expect(root.querySelector('button.ds-list__item.ds-list__item--open')).not.toBeNull()
  })

  it('shows short facts side by side, without a sign between them, in the « Liste » section', () => {
    const facts = [...mount().querySelectorAll('section[aria-labelledby="ds-list"] .ds-parts')]
    expect(facts.map(f => [...f.children].map(c => c.textContent))).toEqual([['15:00–17:00', 'Tournoi'], ['Grande tente', 'Terminé']])
  })

  it('shows a row of statuses under a title in the « Liste » section', () => {
    const root = mount()
    const statuses = root.querySelector('section[aria-labelledby="ds-list"] .ds-list__item > .ds-list__statuses')!
    expect([...statuses.children].map(s => [s.localName, s.textContent])).toEqual([['ds-status', '1 / 3'], ['ds-status', 'il manque 1']])
  })

  it('has a « Histogramme » section: a stacked bar chart of two series with its text legend', () => {
    const root = mount()
    const s = root.querySelector('section[aria-labelledby="ds-bar-chart"]')!
    expect(s.querySelector('h2')?.textContent).toBe('Histogramme')
    const chart = s.querySelector('ds-bar-chart')!
    expect(chart.getAttribute('series')).toBe('Adultes|Enfants')
    expect(chart.querySelectorAll('svg g.ds-bar-chart__bar').length).toBeGreaterThanOrEqual(3)
    expect(chart.querySelector('svg')?.getAttribute('aria-label')).toMatch(/ : pic de \d+ entrées? à /)
    expect([...chart.querySelectorAll('.ds-bar-chart__legend > li')].map(li => li.textContent)).toEqual(['Adultes', 'Enfants'])
  })

  it('bar-chart.css: series filled with the series tokens, axis text in SVG units, coloured by tokens, imported by the index', () => {
    const css = readFileSync('src/design-system/components/bar-chart.css', 'utf8')
    expect(css).toMatch(ruleSetting('.ds-bar-chart__segment--1', 'fill:\\s*var\\(--color-series-1\\)'))
    expect(css).toMatch(ruleSetting('.ds-bar-chart__segment--2', 'fill:\\s*var\\(--color-series-2\\)'))
    expect(css).toMatch(ruleSetting('.ds-bar-chart__swatch--1', 'background:\\s*var\\(--color-series-1\\)'))
    expect(css).toMatch(ruleSetting('.ds-bar-chart__swatch--2', 'background:\\s*var\\(--color-series-2\\)'))
    expect(css).toMatch(ruleSetting('.ds-bar-chart__axis', 'font-size:\\s*12px'))
    expect(css).toMatch(ruleSetting('.ds-bar-chart__axis', 'fill:\\s*var\\(--color-text-muted\\)'))
    expect(css).toMatch(ruleSetting('.ds-bar-chart__total', 'fill:\\s*var\\(--color-text\\)'))
    expect(css).toMatch(ruleSetting('.ds-bar-chart__scroll', 'overflow-x:\\s*auto'))
    expect(css).not.toMatch(/transition|animation/)
    expect(readFileSync('src/design-system/index.css', 'utf8')).toContain('./components/bar-chart.css')
    expect(readFileSync('src/design-system/index.ts', 'utf8')).toContain("import './components/DsBarChart'")
  })

  it('has a « Tableau » section: a captioned table with column and row headers, numbers and a total row', () => {
    const root = mount()
    const s = root.querySelector('section[aria-labelledby="ds-table"]')!
    expect(s.querySelector('h2')?.textContent).toBe('Tableau')
    const scroll = s.querySelector('.ds-table-scroll')!
    const table = scroll.querySelector(':scope > table.ds-table')!
    const caption = table.querySelector(':scope > caption')!
    expect(caption.textContent).not.toBe('')
    // The scroll wrapper is reachable by keyboard and named by the caption.
    expect(scroll.getAttribute('tabindex')).toBe('0')
    expect(scroll.getAttribute('role')).toBe('region')
    expect(scroll.getAttribute('aria-labelledby')).toBe(caption.id)
    const heads = [...table.querySelectorAll('thead th')]
    expect(heads.length).toBeGreaterThanOrEqual(2)
    for (const th of heads) expect(th.getAttribute('scope')).toBe('col')
    for (const row of table.querySelectorAll('tbody tr, tfoot tr')) {
      expect(row.firstElementChild?.tagName).toBe('TH')
      expect(row.firstElementChild?.getAttribute('scope')).toBe('row')
    }
    expect(table.querySelector('tfoot tr th')?.textContent).toBe('Total')
    expect(table.querySelectorAll('td.ds-table__num').length).toBeGreaterThan(0)
  })

  it('table.css: token-only table, tabular numbers aligned at the end, bold total row, scroll wrapper, imported by the index', () => {
    const css = readFileSync('src/design-system/components/table.css', 'utf8')
    expect(css).toMatch(ruleSetting('.ds-table-scroll', 'overflow-x:\\s*auto'))
    expect(css).toMatch(ruleSetting('.ds-table', 'border-collapse:\\s*collapse'))
    expect(css).toMatch(ruleSetting('.ds-table', 'font-variant-numeric:\\s*tabular-nums'))
    expect(css).toMatch(ruleSetting('.ds-table', 'background:\\s*var\\(--color-surface\\)'))
    expect(css).toMatch(ruleSetting('.ds-table__num', 'text-align:\\s*end'))
    expect(css).toMatch(/\.ds-table tfoot[^{]*\{[^}]*font-weight:\s*var\(--font-weight-bold\)/)
    expect(css).toMatch(/\.ds-table caption[^{]*\{[^}]*text-align:\s*start/)
    expect(readFileSync('src/design-system/index.css', 'utf8')).toContain('./components/table.css')
  })

  it('initTheme applies the stored preference', () => {
    initTheme({ load: () => 'normal', save: () => {} })
    expect(document.documentElement.dataset.theme).toBe('normal')
  })
})
