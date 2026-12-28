import type { DsMenu } from '../components/DsMenu'
import './catalogue.css'
import { tokens } from '../tokens/tokens'
import { THEME_PREFERENCES, parseThemePreference } from '../theme/ThemePreference'
import { THEME_LABELS, setThemePreference } from '../index'
import { LocalStorageThemeStore } from '../theme/LocalStorageThemeStore'
import type { ThemeStore } from '../theme/ThemeStore'
import '../components/DsIcon'
import '../components/DsStatus'
import '../components/DsStepper'
import '../components/DsDrawer'
import '../components/DsBarChart'
import { ICONS } from '../components/icons'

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
  s.className = 'ds-cat-section ds-section'
  const body = el('div', {}, ...content)
  body.className = 'ds-stack'
  s.append(el('h2', { id, textContent: title }), body)
  return s
}

function themeSelector(store: ThemeStore): HTMLElement {
  const select = el('select', { id: 'ds-theme-select' })
  for (const pref of THEME_PREFERENCES) {
    select.append(el('option', { value: pref, textContent: THEME_LABELS[pref] }))
  }
  select.value = store.load()
  select.addEventListener('change', () => {
    setThemePreference(parseThemePreference(select.value), store)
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
    const p = el('p', { textContent: `${name} : Le festival commence à 18 h` })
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

/**
 * Field error contract (spec 4.9): the error container always exists and is a live region;
 * showing or clearing an error only fills or empties its text, so screen readers announce it.
 */
function setFieldError(input: HTMLInputElement, error: HTMLElement, message: string | null): void {
  if (message) {
    const warning = el('ds-icon', {})
    warning.setAttribute('name', 'warning')
    error.replaceChildren(warning, el('span', { textContent: message }))
    input.setAttribute('aria-invalid', 'true')
  } else {
    error.replaceChildren()
    input.removeAttribute('aria-invalid')
  }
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
  const error = el('p', { id: `${id}-error` })
  error.className = 'ds-field__error'
  error.setAttribute('aria-live', 'polite')
  describedBy.push(error.id)
  wrapper.append(error)
  input.setAttribute('aria-describedby', describedBy.join(' '))
  setFieldError(input, error, opts.error ?? null)
  return wrapper
}

function liveValidationDemo(): HTMLElement {
  const wrapper = field('ds-field-live', 'Code postal', { hint: 'Démo : « Vérifier » remplit ou vide le texte d\'erreur.' })
  const input = wrapper.querySelector<HTMLInputElement>('.ds-field__input')!
  const error = wrapper.querySelector<HTMLElement>('.ds-field__error')!
  const check = button('secondary', 'Vérifier')
  check.dataset.demo = 'field-check'
  check.addEventListener('click', () => {
    setFieldError(input, error, /^\d{5}$/.test(input.value) ? null : 'Le code postal doit contenir 5 chiffres.')
  })
  const row = el('div', {})
  row.className = 'ds-field__row'
  input.replaceWith(row)
  row.append(input, check)
  return wrapper
}

function fieldSection(): HTMLElement {
  return section('ds-fields', 'Champs',
    field('ds-field-normal', 'Nom du bénévole'),
    field('ds-field-hint', 'Courriel', { hint: 'Utilisé pour envoyer le planning.' }),
    field('ds-field-error', 'Téléphone', { error: 'Le numéro doit contenir 10 chiffres.' }),
    liveValidationDemo(),
  )
}

function selectSection(): HTMLElement {
  const wrapper = field('ds-select-role', 'Rôle', { hint: 'Même rendu que le champ : bordure, hauteur, focus, deux thèmes.' })
  const input = wrapper.querySelector('.ds-field__input')!
  const select = el('select', { id: 'ds-select-role' })
  select.className = 'ds-field__input'
  select.setAttribute('aria-describedby', input.getAttribute('aria-describedby') ?? '')
  for (const [value, label] of [['', 'Aucun rôle'], ['staff', 'Staff'], ['admin', 'Admin']]) {
    select.append(el('option', { value, textContent: label }))
  }
  input.replaceWith(select)
  return section('ds-selects', 'Liste déroulante', wrapper)
}

function chip(label: string, opts: { pressed?: boolean; count?: number } = {}): HTMLButtonElement {
  const b = el('button', { type: 'button' }, label)
  b.className = opts.count === undefined ? 'ds-chip' : 'ds-chip ds-chip--warning'
  b.setAttribute('aria-pressed', String(opts.pressed === true))
  if (opts.count !== undefined) {
    const count = el('span', { textContent: String(opts.count) })
    count.className = 'ds-chip__count'
    b.append(' ', count)
  }
  return b
}

function chipGroup(label: string, className: string, ...chips: HTMLButtonElement[]): HTMLElement {
  const group = el('div', {}, ...chips)
  group.className = className
  group.setAttribute('role', 'group')
  group.setAttribute('aria-label', label)
  return group
}

function chipSection(): HTMLElement {
  return section('ds-chips', 'Puce de filtre',
    chipGroup('Jours', 'ds-chips ds-chips--joined', chip('Ven'), chip('Sam', { pressed: true }), chip('Dim')),
    chipGroup('Filtres', 'ds-chips', chip('À compléter', { count: 3 }), chip('À compléter', { count: 3, pressed: true })),
  )
}

function searchBox(name: string): HTMLElement {
  const input = el('input', { type: 'search', placeholder: name })
  input.className = 'ds-field__input'
  input.setAttribute('aria-label', name)
  const box = el('div', {}, icon('search'), input)
  box.className = 'ds-search'
  return box
}

function sortMenu(value: string): DsMenu {
  const menu = el('ds-menu', {})
  menu.setAttribute('label', 'Trier par')
  menu.setAttribute('icon', 'sort')
  menu.options = [{ value: 'name', label: 'Nom' }, { value: 'slots', label: 'Nombre de créneaux' }]
  menu.value = value
  return menu
}

function menuSection(): HTMLElement {
  const row = el('div', {}, sortMenu('name'), sortMenu('slots'))
  row.className = 'ds-cat-row'
  return section('ds-menus', 'Menu', row)
}

function disclosureSection(): HTMLElement {
  const summary = el('summary', {}, icon('chevron-down'), el('span', { textContent: 'Indisponibles (3)' }))
  summary.className = 'ds-disclosure__summary'
  const details = el('details', {}, summary, el('p', { textContent: 'Camille, Sam et Alex ne sont pas présents à ce créneau.' }))
  details.className = 'ds-disclosure'
  return section('ds-disclosures', 'Section repliable', details)
}

function textareaSection(): HTMLElement {
  const wrapper = field('ds-textarea-note', 'Note', { hint: 'Même rendu que le champ, au moins 6 lignes.' })
  const input = wrapper.querySelector('.ds-field__input')!
  const area = el('textarea', { id: 'ds-textarea-note' })
  area.className = 'ds-field__input'
  area.setAttribute('aria-describedby', input.getAttribute('aria-describedby') ?? '')
  input.replaceWith(area)
  return section('ds-textareas', 'Zone de texte', wrapper)
}

function statusSection(): HTMLElement {
  const tones: [string, string][] = [
    ['neutral', '0 / 3'],
    ['warning', '1 / 3'],
    ['success', '3 / 3'],
    ['danger', '2 / 2, complet'],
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

function notice(tone: string, icon: string, id: string, title: string, body: string, action: string): HTMLElement {
  const iconEl = el('ds-icon', {})
  iconEl.setAttribute('name', icon)
  iconEl.className = 'ds-notice__icon'
  const heading = el('h2', { id, textContent: title })
  heading.className = 'ds-notice__title'
  const text = el('p', { textContent: body })
  text.className = 'ds-notice__body'
  const actions = el('div', {}, button('secondary', action))
  actions.className = 'ds-notice__actions'
  const n = el('section', {}, iconEl, heading, text, actions)
  n.className = `ds-notice ds-notice--${tone}`
  n.setAttribute('aria-labelledby', id)
  return n
}

/** Without its icon the message takes the full width. */
function noticeWithoutIcon(): HTMLElement {
  const n = notice('info', 'info', 'ds-notice-no-icon', 'Indique les jours du festival', 'Sans icône, le message prend toute la largeur.', 'Configurer')
  n.querySelector('.ds-notice__icon')!.remove()
  return n
}

/** Inline confirmation of an irreversible action: warning notice, title focused on opening, danger then cancel. */
function confirmationNotice(): HTMLElement {
  const n = notice('warning', 'warning', 'ds-notice-confirm', 'Réinitialiser Crew\u00a0?',
    'Toutes les données Crew seront effacées. Les jours du festival, utilisés par Fest, et les liens des comptes seront aussi effacés. Cette action est irréversible.', 'Annuler')
  const title = n.querySelector<HTMLElement>('.ds-notice__title')!
  title.tabIndex = -1
  const body = n.querySelector<HTMLElement>('.ds-notice__body')!
  body.id = 'ds-notice-confirm-body'
  n.setAttribute('aria-describedby', body.id)
  n.querySelector('.ds-notice__actions')!.prepend(button('danger', 'Confirmer la réinitialisation'))
  return n
}

function noticeSection(): HTMLElement {
  return section('ds-notices', 'Message',
    notice('info', 'info', 'ds-notice-info', 'Information', 'Un message neutre qui bloque ou explique la page.', 'Compris'),
    notice('warning', 'warning', 'ds-notice-warning', 'Accès en attente', 'Ton compte n\u2019a pas encore accès à cette page.', 'Se déconnecter'),
    notice('danger', 'close', 'ds-notice-danger', 'Service injoignable', 'Impossible de joindre le service pour le moment.', 'Réessayer'),
    noticeWithoutIcon(),
    el('p', { textContent: 'Confirmation en ligne d\u2019une action irréversible (focus sur le titre à l\u2019ouverture) :' }),
    confirmationNotice(),
  )
}

/** The page column is shown as a div: the catalogue already has its own <main>. */
function pageSection(): HTMLElement {
  const demo = el('div', {}, el('p', { textContent: 'Contenu d\u2019un écran : colonne centrée, largeur maximale --page-max-width, marge intérieure --space-4.' }))
  demo.className = 'ds-page'
  return section('ds-page', 'Page', demo)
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

function segmentedSection(): HTMLElement {
  const seg = el('ds-segmented', {})
  seg.setAttribute('label', 'Vue')
  seg.setAttribute('value', 'todo')
  const names: Record<string, string> = { todo: 'À compléter', volunteer: 'Par bénévole', grid: 'Grille' }
  for (const [value, text] of Object.entries(names)) seg.append(el('button', { value, textContent: text }))
  const off = el('button', { value: 'mine', textContent: 'Mes créneaux', title: 'Compte non relié à un·e bénévole' })
  off.setAttribute('aria-disabled', 'true')
  seg.append(off)
  const status = el('p', { textContent: `Vue choisie : ${names.todo}` })
  seg.addEventListener('change', e => {
    status.textContent = `Vue choisie : ${names[(e as CustomEvent<{ value: string }>).detail.value]}`
  })
  return section('ds-views', 'Vues', el('div', {}, seg), status)
}

function iconButton(icon: string, label: string): HTMLButtonElement {
  const b = el('button', { type: 'button' })
  b.className = 'ds-button ds-button--icon ds-button--ghost'
  const glyph = el('ds-icon', {})
  glyph.setAttribute('name', icon)
  glyph.setAttribute('label', label)
  b.append(glyph)
  return b
}

function listSection(): HTMLElement {
  const list = el('ul', {})
  list.className = 'ds-list'
  for (const [name, meta] of [['Bar', '3 créneaux'], ['Accueil', '2 créneaux'], ['Cuisine', '4 créneaux']]) {
    const main = el('button', { type: 'button' },
      el('span', { textContent: name }),
      el('span', { textContent: meta }),
    )
    main.className = 'ds-list__item'
    main.children[0]!.className = 'ds-list__title'
    main.children[1]!.className = 'ds-list__meta'
    const actions = el('div', {}, iconButton('edit', `Modifier ${name}`), iconButton('trash', `Supprimer ${name}`))
    actions.className = 'ds-list__actions'
    list.append(el('li', {}, main, actions))
  }
  const open = el('button', { type: 'button' },
    el('span', { textContent: 'Camille' }),
    el('span', { textContent: 'Ouvre sa fiche' }),
  )
  open.className = 'ds-list__item ds-list__item--open'
  open.children[0]!.className = 'ds-list__title'
  open.children[1]!.className = 'ds-list__meta'
  list.append(el('li', {}, open))
  const add = el('button', { type: 'button' })
  add.className = 'ds-list__add'
  const plus = el('ds-icon', {})
  plus.setAttribute('name', 'plus')
  add.append(plus, el('span', { textContent: 'Nouveau poste' }))
  list.append(el('li', {}, add))
  const past = el('div', {}, el('span', { textContent: 'Accueil 14:00–16:00' }), el('span', { textContent: 'Terminé' }))
  past.className = 'ds-list__item ds-list__item--past'
  past.children[0]!.className = 'ds-list__title'
  past.children[1]!.className = 'ds-list__meta'
  past.setAttribute('aria-label', 'Accueil 14:00–16:00 (passé)')
  list.append(el('li', {}, past))
  const missing = el('ds-status', {}, el('span', { textContent: 'il manque 1' }))
  missing.setAttribute('tone', 'warning')
  const statuses = el('span', {}, el('ds-status', {}, el('span', { textContent: '1 / 3' })), missing)
  statuses.className = 'ds-list__statuses'
  const facts = (className: string, ...texts: string[]): HTMLElement => {
    const row = el('span', {}, ...texts.map(textContent => el('span', { textContent })))
    row.className = `${className} ds-parts`
    return row
  }
  const filled = el('div', {}, facts('ds-list__title', '15:00–17:00', 'Tournoi'), facts('ds-list__meta', 'Grande tente', 'Terminé'), statuses)
  filled.className = 'ds-list__item'
  const register = el('button', { type: 'button', textContent: 'Inscrire' })
  register.className = 'ds-button ds-button--secondary'
  list.append(el('li', {}, filled, register))
  return section('ds-list', 'Liste', list)
}

function cardSection(): HTMLElement {
  const card = el('div', {},
    el('h3', { textContent: 'Dans 20 min' }),
    el('p', { textContent: 'Bar 18:00–20:00' }),
    el('p', { textContent: 'Avec Inès, Tom' }),
    el('div', {}, button('secondary', 'Changer'), button('ghost', 'Me retirer')),
  )
  card.className = 'ds-card'
  card.children[0]!.className = 'ds-card__title'
  card.children[1]!.className = 'ds-card__text'
  card.children[2]!.className = 'ds-card__meta'
  card.children[3]!.className = 'ds-card__actions'
  return section('ds-card', 'Carte', card)
}

function figuresSection(): HTMLElement {
  const list = el('dl', {})
  list.className = 'ds-figures'
  for (const [label, value] of [['Total', '142'], ['Adultes', '98'], ['Enfants', '44']]) {
    const item = el('div', {}, el('dt', { textContent: label }), el('dd', { textContent: value }))
    item.className = 'ds-figures__item'
    item.children[0]!.className = 'ds-figures__label'
    item.children[1]!.className = 'ds-figures__value'
    list.append(item)
  }
  return section('ds-figures', 'Chiffres clés', list)
}

const HOURS: ReadonlyArray<readonly [string, number, number]> = [
  ['14 h', 10, 5], ['15 h', 18, 9], ['16 h', 0, 0], ['17 h', 6, 4],
]

function barChartSection(): HTMLElement {
  const chart = el('ds-bar-chart', {})
  chart.setAttribute('label', 'Samedi 4 juillet')
  chart.setAttribute('series', 'Adultes|Enfants')
  chart.data = HOURS.map(([label, adults, children]) => ({ label, values: [adults, children] }))
  return section('ds-bar-chart', 'Histogramme', chart,
    el('p', { textContent: 'Le graphique est une image résumée : les chiffres sont aussi donnés dans un tableau (voir « Tableau »).' }))
}

function numberCell(tag: 'td' | 'th', value: string): HTMLTableCellElement {
  const cell = el(tag, { textContent: value })
  cell.className = 'ds-table__num'
  if (tag === 'th') cell.scope = 'col'
  return cell
}

function rowHeader(text: string): HTMLTableCellElement {
  return el('th', { scope: 'row', textContent: text })
}

function tableSection(): HTMLElement {
  const caption = el('caption', { id: 'ds-table-caption', textContent: 'Entrées par heure, samedi 4 juillet' })
  const head = el('thead', {}, el('tr', {},
    el('th', { scope: 'col', textContent: 'Heure' }),
    numberCell('th', 'Adultes'), numberCell('th', 'Enfants'), numberCell('th', 'Total'),
  ))
  const body = el('tbody', {}, ...HOURS.map(([label, adults, children]) => el('tr', {},
    rowHeader(`${label}–${String(Number.parseInt(label, 10) + 1).padStart(2, '0')} h`),
    numberCell('td', String(adults)), numberCell('td', String(children)), numberCell('td', String(adults + children)),
  )))
  const sum = (i: 1 | 2) => HOURS.reduce((n, h) => n + h[i], 0)
  const foot = el('tfoot', {}, el('tr', {},
    rowHeader('Total'),
    numberCell('td', String(sum(1))), numberCell('td', String(sum(2))), numberCell('td', String(sum(1) + sum(2))),
  ))
  const table = el('table', {}, caption, head, body, foot)
  table.className = 'ds-table'
  const scroll = el('div', {}, table)
  scroll.className = 'ds-table-scroll'
  scroll.setAttribute('role', 'region')
  scroll.setAttribute('aria-labelledby', caption.id)
  scroll.tabIndex = 0
  return section('ds-table', 'Tableau', scroll)
}

function drawerSection(): HTMLElement {
  const drawer = el('ds-drawer', {})
  drawer.setAttribute('heading', 'Bar')
  const wrapper = field('ds-drawer-name', 'Nom du poste')
  wrapper.querySelector<HTMLInputElement>('.ds-field__input')!.value = 'Bar'
  const save = button('primary', 'Enregistrer')
  drawer.append(wrapper, save)
  const open = button('secondary', 'Ouvrir le panneau')
  open.addEventListener('click', () => drawer.open(open))
  save.addEventListener('click', () => drawer.close())
  return section('ds-drawers', 'Panneau latéral', open, drawer)
}

function toastSection(): HTMLElement {
  const toaster = el('ds-toaster', {})
  const status = el('p', { textContent: '' })
  const trigger = button('secondary', 'Supprimer le poste (démo)')
  trigger.addEventListener('click', () => {
    status.textContent = ''
    toaster.show({
      message: 'Poste « Bar » supprimé',
      actionLabel: 'Annuler',
      onAction: () => { status.textContent = 'Suppression annulée' },
      // The deferred delete is committed when the toast closes without « Annuler ».
      onClose: reason => { if (reason !== 'action') status.textContent = 'Suppression confirmée' },
    })
  })
  // By default a message replaces the current toast at once (immediate feedback; the delete is committed).
  const message = button('secondary', 'Afficher un message (démo)')
  message.addEventListener('click', () => toaster.show({ message: 'Action refusée' }))
  // Opt-in for a late asynchronous refusal: it waits for the « Annuler » toast (the delete is not committed).
  const late = button('secondary', 'Refus arrivé plus tard (démo)')
  late.addEventListener('click', () => toaster.show({ message: 'Saisie refusée', waitForAction: true }))
  const row = el('div', {}, trigger, message, late)
  row.className = 'ds-cat-row'
  return section('ds-toasts', 'Toast', row, status, toaster)
}

function icon(name: string): HTMLElement {
  const i = el('ds-icon', {})
  i.setAttribute('name', name)
  return i
}

function navLink(className: string, iconName: string, label: string, current = false): HTMLAnchorElement {
  const a = el('a', { href: '#ds-navigation' }, icon(iconName), el('span', { textContent: label }))
  a.className = className
  if (current) a.setAttribute('aria-current', 'page')
  return a
}

function appBar(): HTMLElement {
  const brand = el('a', { href: '#ds-navigation', textContent: 'Ludinator' })
  brand.className = 'ds-app-bar__brand'
  const list = el('ul', {},
    el('li', {}, navLink('ds-nav__link', 'users', 'Crew', true)),
    el('li', {}, navLink('ds-nav__link', 'ticket', 'Fest')),
  )
  list.className = 'ds-nav__list'
  const nav = el('nav', {}, list)
  nav.className = 'ds-app-bar__nav ds-nav'
  nav.setAttribute('aria-label', 'Modules')
  const offline = el('ds-status', {}, 'Hors ligne : 2 actions en attente')
  offline.setAttribute('tone', 'warning')
  const live = el('div', {}, offline)
  live.setAttribute('role', 'status')
  const meta = el('div', {}, el('span', { textContent: 'Édition 2026' }), live)
  meta.className = 'ds-app-bar__meta'
  const actions = el('div', {}, iconButton('user-circle', 'Moi'))
  actions.className = 'ds-app-bar__actions'
  const bar = el('header', {}, brand, nav, meta, actions)
  bar.className = 'ds-app-bar'
  return bar
}

function bottomNav(): HTMLElement {
  const me = el('button', { type: 'button' }, icon('user-circle'), el('span', { textContent: 'Moi' }))
  me.className = 'ds-bottom-nav__item'
  const nav = el('nav', {},
    navLink('ds-bottom-nav__item', 'users', 'Crew', true),
    navLink('ds-bottom-nav__item', 'ticket', 'Fest'),
    me,
  )
  nav.className = 'ds-bottom-nav'
  nav.setAttribute('aria-label', 'Navigation principale')
  return nav
}

function navigationSection(): HTMLElement {
  // The real bottom bar is fixed and shown only under 40rem; the catalogue frame keeps it in flow, always visible.
  const device = el('div', {}, bottomNav())
  device.className = 'ds-cat-device'
  return section('ds-navigation', 'Navigation',
    appBar(),
    el('p', { textContent: 'Barre du bas (téléphone, sous 40rem) :' }),
    device,
  )
}

function layoutSection(): HTMLElement {
  const count = el('span', { textContent: '(3)' })
  count.className = 'ds-section__count'
  const title = el('h3', {}, 'Bénévoles ', count)
  const meta = el('span', { textContent: '1 à compléter' })
  meta.className = 'ds-section__meta'
  const add = button('secondary', 'Ajouter')
  add.prepend(icon('plus'))
  const headerActions = el('div', {}, add)
  headerActions.className = 'ds-section__actions'
  const heading = el('div', {}, title, meta)
  heading.className = 'ds-section__heading'
  const header = el('div', {}, heading, headerActions)
  header.className = 'ds-section__header'

  const searchRow = el('div', {}, searchBox('Rechercher'), sortMenu('name'))
  searchRow.className = 'ds-toolbar__search'
  const toolbar = el('div', {}, chipGroup('Jours', 'ds-chips ds-chips--joined', chip('Sam'), chip('Dim')), searchRow)
  toolbar.className = 'ds-toolbar'

  const list = el('ul', {}, ...['Camille', 'Inès', 'Tom'].map(name => {
    const row = el('div', {}, el('span', { textContent: name }))
    row.className = 'ds-list__item'
    row.children[0]!.className = 'ds-list__title'
    return el('li', {}, row)
  }))
  list.className = 'ds-list'
  const volunteers = el('div', {}, header, toolbar, list)
  volunteers.className = 'ds-section'

  const invite = field('ds-layout-invite', 'Courriel à inviter')
  const control = invite.querySelector('.ds-field__input')!
  const row = el('div', {})
  row.className = 'ds-field__row'
  control.replaceWith(row)
  row.append(control, button('secondary', 'Inviter'))

  const actions = el('div', {}, button('primary', 'Enregistrer'), button('ghost', 'Annuler'))
  actions.className = 'ds-actions'
  const stack = el('div', {}, volunteers, invite, actions)
  stack.className = 'ds-stack'
  return section('ds-layout', 'Mise en page', stack)
}

type SectionRenderer = () => HTMLElement

// Add a new brick's section: write one function above and add one line here.
const SECTIONS: readonly SectionRenderer[] = [colourSection, typographySection, iconSection, buttonSection, fieldSection, selectSection, textareaSection, chipSection, menuSection, disclosureSection, statusSection, noticeSection, pageSection, stepperSection, segmentedSection, listSection, cardSection, figuresSection, tableSection, barChartSection, drawerSection, toastSection, navigationSection, layoutSection]

export function renderCatalogue(root: HTMLElement, store: ThemeStore = new LocalStorageThemeStore()): void {
  root.classList.add('ds-sections')
  root.replaceChildren(
    el('h1', { textContent: 'Ludinator : design system' }),
    themeSelector(store),
    ...SECTIONS.map(render => render()),
  )
}
