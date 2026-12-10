import './catalogue.css'
import { tokens } from '../tokens/tokens'
import { THEME_PREFERENCES, parseThemePreference } from '../theme/ThemePreference'
import type { ThemePreference } from '../theme/ThemePreference'
import { applyTheme } from '../theme/applyTheme'
import { LocalStorageThemeStore } from '../theme/LocalStorageThemeStore'
import type { ThemeStore } from '../theme/ThemeStore'
import '../components/DsIcon'
import '../components/DsStatus'
import '../components/DsStepper'
import { ICONS } from '../components/icons'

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
  s.className = 'ds-cat-section'
  s.append(el('h2', { id, textContent: title }), ...content)
  return s
}

function themeSelector(store: ThemeStore): HTMLElement {
  const select = el('select', { id: 'ds-theme-select' })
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
  wrapper.className = 'ds-cat-theme'
  return wrapper
}

function colourSection(): HTMLElement {
  const list = el('ul', {})
  list.className = 'ds-cat-swatches'
  const names = Object.keys(tokens.themes.normal).filter(name => name.startsWith('color-'))
  for (const name of names) {
    const chip = el('span', {})
    chip.className = 'ds-cat-chip'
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
    p.className = `ds-cat-${name}`
    return p
  })
  return section('ds-typography', 'Typographie', ...samples)
}

function iconSection(): HTMLElement {
  const list = el('ul', {})
  list.className = 'ds-cat-icons'
  for (const name of Object.keys(ICONS)) {
    const icon = el('ds-icon', {})
    icon.setAttribute('name', name)
    const item = el('li', {}, icon, ' ', el('code', { textContent: name }))
    item.dataset.icon = name
    list.append(item)
  }
  const example = el('ds-icon', {})
  example.setAttribute('name', 'trash')
  example.setAttribute('label', 'Supprimer')
  return section('ds-icons', 'Icônes', list, el('p', {}, 'Icône avec libellé accessible : ', example))
}

function button(variant: string, label: string, extra: Record<string, string> = {}): HTMLButtonElement {
  const b = el('button', { type: 'button', textContent: label })
  b.className = `ds-button ds-button--${variant}`
  for (const [k, v] of Object.entries(extra)) b.setAttribute(k, v)
  return b
}

function buttonSection(): HTMLElement {
  const icon = el('button', { type: 'button' })
  icon.className = 'ds-button ds-button--icon ds-button--secondary'
  const glyph = el('ds-icon', {})
  glyph.setAttribute('name', 'trash')
  glyph.setAttribute('label', 'Supprimer')
  icon.append(glyph)
  const iconByAria = el('button', { type: 'button' })
  iconByAria.className = 'ds-button ds-button--icon ds-button--ghost'
  iconByAria.setAttribute('aria-label', 'Ajouter')
  const plus = el('ds-icon', {})
  plus.setAttribute('name', 'plus')
  iconByAria.append(plus)
  const row = el('div', {},
    button('primary', 'Valider'),
    button('secondary', 'Annuler'),
    button('danger', 'Supprimer'),
    button('ghost', 'Voir plus'),
    icon,
    iconByAria,
    button('primary', 'Indisponible', { disabled: '' }),
  )
  row.className = 'ds-cat-row'
  return section('ds-buttons', 'Boutons', row, blockButton())
}

function blockButton(): HTMLButtonElement {
  const b = button('primary', 'Pleine largeur')
  b.classList.add('ds-button--block')
  return b
}

function field(id: string, label: string, opts: { hint?: string; error?: string } = {}): HTMLElement {
  const input = el('input', { id, type: 'text' })
  input.className = 'ds-field__input'
  const describedBy: string[] = []
  const wrapper = el('div', {}, el('label', { htmlFor: id, textContent: label }), input)
  wrapper.className = 'ds-field'
  wrapper.firstElementChild?.classList.add('ds-field__label')
  if (opts.hint) {
    const hint = el('p', { id: `${id}-hint`, textContent: opts.hint })
    hint.className = 'ds-field__hint'
    describedBy.push(hint.id)
    wrapper.append(hint)
  }
  if (opts.error) {
    const warning = el('ds-icon', {})
    warning.setAttribute('name', 'warning')
    const error = el('p', { id: `${id}-error` }, warning, el('span', { textContent: opts.error }))
    error.className = 'ds-field__error'
    describedBy.push(error.id)
    input.setAttribute('aria-invalid', 'true')
    wrapper.append(error)
  }
  if (describedBy.length > 0) input.setAttribute('aria-describedby', describedBy.join(' '))
  return wrapper
}

function fieldSection(): HTMLElement {
  return section('ds-fields', 'Champs',
    field('ds-field-normal', 'Nom du bénévole'),
    field('ds-field-hint', 'Courriel', { hint: 'Utilisé pour envoyer le planning.' }),
    field('ds-field-error', 'Téléphone', { error: 'Le numéro doit contenir 10 chiffres.' }),
  )
}

function statusSection(): HTMLElement {
  const tones: [string, string][] = [
    ['neutral', '0 / 3'],
    ['warning', '1 / 3'],
    ['success', '3 / 3'],
    ['danger', '2 / 2 · complet'],
  ]
  const row = el('div', {})
  row.className = 'ds-cat-row'
  for (const [tone, text] of tones) {
    const status = el('ds-status', {}, text)
    status.setAttribute('tone', tone)
    row.append(status)
  }
  return section('ds-states', 'États', row)
}

function stepper(label: string, value: number, max = 99): HTMLElement {
  const s = el('ds-stepper', {})
  s.setAttribute('label', label)
  s.setAttribute('value', String(value))
  s.setAttribute('min', '0')
  s.setAttribute('max', String(max))
  return s
}

function stepperSection(): HTMLElement {
  const row = el('div', {}, stepper('Adultes', 1), stepper('Enfants', 0), stepper('Places', 4, 4))
  row.className = 'ds-cat-row'
  return section('ds-steppers', 'Stepper', row)
}

type SectionRenderer = () => HTMLElement

// Add a new brick's section: write one function above and add one line here.
const SECTIONS: readonly SectionRenderer[] = [colourSection, typographySection, iconSection, buttonSection, fieldSection, statusSection, stepperSection]

export function renderCatalogue(root: HTMLElement, store: ThemeStore = new LocalStorageThemeStore()): void {
  root.replaceChildren(
    el('h1', { textContent: 'Ludinator — Design system' }),
    themeSelector(store),
    ...SECTIONS.map(render => render()),
  )
}
