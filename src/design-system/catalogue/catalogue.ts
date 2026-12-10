import { tokens } from '../tokens/tokens'
import { THEME_PREFERENCES, parseThemePreference } from '../theme/ThemePreference'
import type { ThemePreference } from '../theme/ThemePreference'
import { applyTheme } from '../theme/applyTheme'
import { LocalStorageThemeStore } from '../theme/LocalStorageThemeStore'
import type { ThemeStore } from '../theme/ThemeStore'

const PREFERENCE_LABELS: Record<ThemePreference, string> = {
  auto: 'Auto',
  normal: 'Normal',
  contrast: 'Fort contraste',
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}

function section(id: string, title: string, ...content: Node[]): HTMLElement {
  const s = el('section', {})
  s.setAttribute('aria-labelledby', id)
  s.style.marginBlockEnd = 'var(--space-6)'
  s.append(el('h2', { id, textContent: title }), ...content)
  return s
}

function themeSelector(store: ThemeStore): HTMLElement {
  const select = el('select', { id: 'ds-theme-select' })
  select.style.minHeight = 'var(--target-min)'
  for (const pref of THEME_PREFERENCES) {
    select.append(el('option', { value: pref, textContent: PREFERENCE_LABELS[pref] }))
  }
  select.value = store.load()
  select.addEventListener('change', () => {
    const pref = parseThemePreference(select.value)
    applyTheme(document.documentElement, pref)
    store.save(pref)
  })
  const wrapper = el('div', {}, el('label', { htmlFor: 'ds-theme-select', textContent: 'Thème' }), ' ', select)
  wrapper.style.marginBlockEnd = 'var(--space-5)'
  return wrapper
}

function colourSection(): HTMLElement {
  const list = el('ul', {})
  list.style.cssText =
    'list-style:none;padding:0;margin:0;display:grid;gap:var(--space-3);grid-template-columns:repeat(auto-fill,minmax(14rem,1fr))'
  const names = Object.keys(tokens.themes.normal).filter(name => name.startsWith('color-'))
  for (const name of names) {
    const chip = el('span', {})
    chip.style.cssText = `display:block;height:var(--space-6);border:var(--border-width,1px) solid var(--color-border-strong);border-radius:var(--radius-sm);background:var(--${name})`
    chip.setAttribute('aria-hidden', 'true')
    const hex = tokens.themes.normal[name as keyof typeof tokens.themes.normal]
    const item = el('li', {}, chip, el('code', { textContent: name }), ' ', el('span', { textContent: hex }))
    item.dataset.token = name
    list.append(item)
  }
  return section('ds-colours', 'Couleurs', list)
}

function typographySection(): HTMLElement {
  const sizes = Object.keys(tokens.scale).filter(k => k.startsWith('font-size-'))
  const samples = sizes.map(name => {
    const p = el('p', { textContent: `${name} — Le festival commence à 18 h` })
    p.style.fontSize = `var(--${name})`
    return p
  })
  return section('ds-typography', 'Typographie', ...samples)
}

type SectionRenderer = () => HTMLElement

// Add a new brick's section: write one function above and add one line here.
const SECTIONS: readonly SectionRenderer[] = [colourSection, typographySection]

export function renderCatalogue(root: HTMLElement, store: ThemeStore = new LocalStorageThemeStore()): void {
  root.replaceChildren(
    el('h1', { textContent: 'Ludinator — Design system' }),
    themeSelector(store),
    ...SECTIONS.map(render => render()),
  )
}
