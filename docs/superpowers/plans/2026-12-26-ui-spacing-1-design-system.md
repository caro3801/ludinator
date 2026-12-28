# Espacement et sections, étape 1 : design system, Administration, connexion — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Une règle d'espacement unique, portée par des briques de mise en page et gardée par des tests, appliquée à l'Administration, à la page de connexion et (au minimum) à tous les écrans.

**Architecture:** Un nouveau fichier `components/layout.css` espace par `gap` ; aucune brique ne porte plus de marge verticale externe. On pose d'abord les briques, puis on équipe chaque écran, et on retire les marges **en dernier** : entre les deux les écarts sont trop grands, ce qui est attendu : ne rien compenser. Les tokens passent en rem.

**Tech Stack:** CSS (flex, `gap`), Web Components TypeScript, Vitest + jsdom, FreeMarker (thème Keycloak 26.4), playwright-core hors dépôt pour la vérification.

**Spec:** `docs/superpowers/specs/2026-12-26-ui-spacing-revision-design.md` (validée le 2026-12-26, révisée selon les principes d'interface), « Étape 1 » seulement. Crew et Fest ne sont **pas** restructurés ici (étapes 2 et 3).

## Global Constraints

- TDD strict : test rouge, code minimal, test vert, commit. Textes de l'app en français, tutoiement.
- Design system seul : pas d'attribut `style`, pas de couleur, d'écart ou de `z-index` en dur, pas de marge ad hoc dans un écran.
- Écarts : 32 px (`--space-6`) entre sections ; 24 px (`--space-5`) entre sous-sections ; 8 px (`--space-2`) entre un titre et son contenu, et entre une barre d'outils et sa liste ; 16 px (`--space-4`) entre deux briques d'une section.
- rem : `--space-1…8` = 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4 ; `--font-size-xs…2xl` = 0.75, 0.875, 1, 1.125, 1.375, 1.75 ; `--target-min` 2.75, `--target-large` 3.25 ; `--app-bar-height`, `--bottom-nav-height` 4. Restent en px : `--border-width`, `--focus-ring-*`, `--radius-*`.
- `npm test`, jamais `npx vitest`. Après un changement de token, de `base.css` ou d'une brique copiée par Keycloak : `npm run tokens` (régénère aussi `ds.css`), et committer les fichiers générés.
- Ne jamais ajouter de classe à `this` dans un constructeur de Web Component (`NotSupportedError`) : le faire dans `connectedCallback` ou `build()`.
- Ne jamais toucher `VIBE.md`, `ludinator.db`, `.env.keycloak`, `secrets/*`. Pas de push sans demande explicite.
- Travail dans un worktree `.worktrees/ui-spacing`, branche `ui-spacing` ; premier commit : la spec et ce plan.

## Choix faits dans ce plan (à valider)

1. **Comptes** reste en deux sections de même niveau, « Comptes en attente » et « Comptes », comme aujourd'hui. Un titre « Comptes » englobant ferait doublon avec le second.
2. **Panneaux latéraux** (poste, bénévole, activité) : ici une pile régulière à 16 px. Leurs sections (32 px / 8 px) arrivent avec Crew (étape 2) et Fest (étape 3), qui les réorganisent.
3. **Boutons empilés** (connexion : Discord / Google, Valider / Plus tard) : 8 px, par la variante `ds-stack--tight`. À 16 px ils ne se liraient plus comme un groupe.
4. **Boutons côte à côte** (« Ajouter / Annuler » des formulaires de créneau), collés aujourd'hui : brique `ds-actions`, 8 px.
5. **Histogramme** : il grandit avec la taille de texte du navigateur, sinon ses libellés déborderaient une fois les tokens en rem.
6. **Page de déconnexion Keycloak** : redéfinie dans notre thème. Celle du parent n'a aucune classe à laquelle accrocher un écart. `login-username` et `login-password` ne le sont pas : le realm ne les affiche pas (aucun flux personnalisé).
7. **Toast de retrait d'un jour** : « Annuler » remet ce jour dans la liste du moment, sans écraser un changement fait entre-temps par quelqu'un d'autre.

## Review Focus

1. **Texte du navigateur à 200 %** : les totaux et heures de l'histogramme restent entiers et ne se chevauchent pas, et aucun écran ne défile en largeur à 390 px (Task 1 et 3, vérifié en Task 10).
2. **Conteneur vide** (avis absent, « Coller une liste » fermé, personne d'affecté, comptes pas encore chargés) : aucun trou de 16 ou 32 px (Task 2, vérifié en Task 10).
3. **Première erreur d'un champ** : elle est annoncée, donc la région `aria-live` vide reste rendue, jamais en `display: none` (Task 2).
4. **Erreur longue sous « Jour du festival »** : le bouton reste aligné sur le champ, pas sur l'erreur (Task 2 et 4).
5. **Passkey** : les formulaires cachés ne prennent plus de place mais s'envoient toujours, à l'ajout comme à la connexion (Task 8, rejoué en Task 10).

---

### Task 1: Tokens en rem, histogramme à l'échelle

**Files:**
- Modify: `src/design-system/tokens/tokens.ts:44-69`, `src/design-system/components/DsBarChart.ts:127`, `src/design-system/components/bar-chart.css`, `docs/design-system.md:45-51, 192, 261`
- Generated: `src/design-system/tokens/tokens.generated.css`, `keycloak/themes/ludinator/login/resources/css/ds.css`
- Test: `tokens/tokens.test.ts`, `tokens/generateCss.test.ts`, `components/DsBarChart.test.ts`, `catalogue/catalogue.test.ts`

**Interfaces:**
- Produces: mêmes noms de tokens, valeurs de « Global Constraints ». 1 unité SVG de l'histogramme = 1/16 rem.

- [ ] **Step 1: Write the failing tests**

`tokens.test.ts` (et `:74`, `:78` attendent `'4rem'`) :
```ts
describe('units', () => {
  const REM = {
    'space-1': '0.25rem', 'space-2': '0.5rem', 'space-3': '0.75rem', 'space-4': '1rem',
    'space-5': '1.5rem', 'space-6': '2rem', 'space-7': '3rem', 'space-8': '4rem',
    'font-size-xs': '0.75rem', 'font-size-sm': '0.875rem', 'font-size-md': '1rem',
    'font-size-lg': '1.125rem', 'font-size-xl': '1.375rem', 'font-size-2xl': '1.75rem',
    'target-min': '2.75rem', 'target-large': '3.25rem',
    'bottom-nav-height': '4rem', 'app-bar-height': '4rem',
  }
  it('spacing, text sizes, targets and bar heights are in rem (they follow the browser text size)', () => {
    const scaled = Object.entries(tokens.scale)
      .filter(([name]) => /^(space|font-size|target)-|^(app-bar|bottom-nav)-height$/.test(name))
    expect(Object.fromEntries(scaled)).toEqual(REM)
  })
  it('hairlines and radii stay in px', () => {
    const thin = [
      ...Object.entries(tokens.scale).filter(([name]) => /^(radius|focus-ring)-/.test(name)).map(([, v]) => v),
      tokens.themes.normal['border-width'], tokens.themes.contrast['border-width'],
    ]
    expect(thin).toHaveLength(7)
    for (const value of thin) expect(value).toMatch(/^\d+px$/)
  })
})
```
`generateCss.test.ts:11` attend `'  --space-1: 0.25rem;'`. `DsBarChart.test.ts:124-125` devient :
```ts
expect(svg.getAttribute('width')).toBe(`${Number(w) / 16}rem`)
expect(svg.getAttribute('height')).toBe(`${Number(h) / 16}rem`)
```
et on ajoute, dans le même fichier (importer `readFileSync` de `node:fs`) :
```ts
it('sizes its text in SVG units, so text and bars grow together with the browser text size', () => {
  const css = readFileSync('src/design-system/components/bar-chart.css', 'utf8')
  for (const name of ['axis', 'total']) {
    expect(css).toMatch(new RegExp(`\\.ds-bar-chart__${name}\\s*\\{[^}]*font-size:\\s*12px`))
  }
})
```

Dans `catalogue.test.ts`, test « bar-chart.css: series filled with the series tokens… » : l'assertion sur `.ds-bar-chart__axis` attend `'font-size:\\s*12px'` au lieu du token, et le titre dit « axis text in SVG units, coloured by tokens ».

- [ ] **Step 2: Run** `npm test -- src/design-system` → FAIL sur ces seuls tests.
- [ ] **Step 3: Implement.** Valeurs dans `tokens.ts` ; `width`/`height` du svg en `${n / 16}rem`, `viewBox` inchangé ; `font-size: 12px` dans `__axis` et `__total`, avec un commentaire (unité du `viewBox`, pas un pixel d'écran : un token en rem grandirait deux fois). `npm run tokens`. Doc : valeurs en rem avec leur équivalent en px ; l. 192 et 261, le texte fait 12 unités SVG et grandit avec le graphique. Corriger de même les commentaires d'en-tête de `DsBarChart.ts` et `bar-chart.css`.
- [ ] **Step 4: Run** `npm test -- src/design-system keycloak` → PASS.
- [ ] **Step 5: Commit** `feat(design-system): spacing, text and target tokens in rem, bar chart scales with the text`.

### Task 2: Briques de mise en page

**Files:**
- Create: `src/design-system/components/layout.css`
- Modify: `src/design-system/index.css` (après `page.css`), `components/field.css`, `components/notice.css:25-27`, `src/design-system/keycloakTheme.ts`, `catalogue/catalogue.ts`, `docs/design-system.md`
- Test: `src/design-system/components/layout.test.ts` (nouveau), `catalogue/catalogue.test.ts`, `keycloakTheme.test.ts`

**Interfaces — Produces (classes utilisées par toutes les tâches suivantes) :**

| Classe | Rôle | Règles |
|---|---|---|
| `ds-sections` | contient des sections (page, corps de panneau) | colonne flex, `gap: --space-6` |
| `ds-sections--nested` | sous-sections d'une section | `gap: --space-5` |
| `ds-section` | un titre puis son contenu | colonne flex, `gap: --space-2` |
| `ds-section__header` | titre, résumé, actions | rangée flex, `flex-wrap: wrap`, `align-items: center`, `gap: --space-2` |
| `ds-section__meta` | résumé discret | `--font-size-sm`, `--color-text-muted` |
| `ds-section__actions` | à droite | rangée flex, `gap: --space-2`, `margin-inline-start: auto` |
| `ds-stack` | briques empilées | colonne flex, `gap: --space-4` |
| `ds-stack--tight` | boutons empilés | `gap: --space-2` |
| `ds-toolbar` | recherche, tri, puces | rangée flex qui se replie, `align-items: flex-end`, `gap: --space-2` ; `> .ds-field { flex: 1 1 12rem; min-inline-size: 0 }` ; `> .ds-field > .ds-field__input { min-inline-size: 0 }` ; `> .ds-chips { flex-basis: 100% }` |
| `ds-actions` | boutons côte à côte | rangée flex qui se replie, `gap: --space-2` |
| `ds-field__row` (dans `field.css`) | contrôle et bouton **dans** `.ds-field`, entre label et erreur | rangée flex, `flex-wrap: wrap`, `gap: --space-2` ; `> .ds-field__input { flex: 1 1 8rem; min-inline-size: 0 }` |

`ds-section` met 8 px entre tous ses enfants directs : titre, barre d'outils, liste. Plusieurs briques à 16 px vont dans une `ds-stack` à l'intérieur.

- [ ] **Step 1: Write the failing tests** dans `layout.test.ts` :
```ts
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const layout = () => readFileSync('src/design-system/components/layout.css', 'utf8')
const field = () => readFileSync('src/design-system/components/field.css', 'utf8')
const notice = () => readFileSync('src/design-system/components/notice.css', 'utf8')
/** Body of the rule whose whole selector is `selector`. */
const body = (css: string, selector: string) =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(m => m[1].trim() === selector)?.[2] ?? ''

it.each([
  ['.ds-sections', '--space-6'], ['.ds-sections--nested', '--space-5'], ['.ds-section', '--space-2'],
  ['.ds-stack', '--space-4'], ['.ds-stack--tight', '--space-2'],
  ['.ds-toolbar', '--space-2'], ['.ds-actions', '--space-2'], ['.ds-section__header', '--space-2'],
])('%s spaces its children with gap var(%s)', (selector, token) => {
  expect(body(layout(), selector)).toMatch(new RegExp(`gap:\\s*var\\(${token}\\)`))
})
it('an empty container takes no gap; live regions are left alone', () => {
  expect(body(layout(), '.ds-stack > :is(div, ul):empty:not([aria-live], [role="status"], [role="alert"])')).toMatch(/display:\s*none/)
  expect(body(layout(), '.ds-sections > :empty:not([aria-live], [role="status"], [role="alert"])')).toMatch(/display:\s*none/)
})
it('a stack keeps inline bricks at their natural width', () => {
  expect(body(layout(), '.ds-stack > :is(.ds-button:not(.ds-button--block), ds-segmented, ds-status, ds-stepper)')).toMatch(/align-self:\s*flex-start/)
})
it('an empty field error takes no space but stays rendered (live region)', () => {
  const rule = body(field(), '.ds-field__error:empty')
  expect(rule).toMatch(/margin-block-start:\s*calc\(-1 \* var\(--space-1\)\)/)
  expect(rule).not.toMatch(/display/)
})
it('a field row keeps the button next to the input, whatever the error says', () => {
  expect(body(field(), '.ds-field__row')).toMatch(/display:\s*flex/)
  expect(body(field(), '.ds-field__row')).toMatch(/flex-wrap:\s*wrap/)
  expect(body(field(), '.ds-field__row > .ds-field__input')).toMatch(/flex:\s*1 1 8rem/)
})
it('toolbar fields can shrink below the width of their longest option', () => {
  expect(body(layout(), '.ds-toolbar > .ds-field')).toMatch(/min-inline-size:\s*0/)
  expect(body(layout(), '.ds-toolbar > .ds-field > .ds-field__input')).toMatch(/min-inline-size:\s*0/)
})
it('the notice slot carries the gutter, none inside a page', () => {
  expect(body(notice(), '.ds-notice-slot:not(:empty)')).toMatch(/padding:\s*var\(--space-4\)/)
  expect(body(notice(), '.ds-page .ds-notice-slot:not(:empty)')).toMatch(/padding:\s*0/)
  expect(body(notice(), '.ds-notice-slot:empty')).toMatch(/display:\s*none/)
  expect(notice()).not.toMatch(/\.ds-notice-slot\s*>\s*\.ds-notice/)
})
it('is imported by index.css', () => {
  expect(readFileSync('src/design-system/index.css', 'utf8')).toContain('./components/layout.css')
})
```
  - `catalogue.test.ts` : supprimer les tests `:455` et `:466` (remplacés par « the notice slot carries the gutter… »). Ajouter `it('shows the layout bricks: a section with header, toolbar and list, and a field with its button')` : la section du catalogue `ds-layout` contient `.ds-section > .ds-section__header h3`, `.ds-section__actions button`, `.ds-toolbar select`, `.ds-section > .ds-list`, `.ds-stack`, `.ds-actions` et `.ds-field > .ds-field__row > button`.
  - `keycloakTheme.test.ts` : `SOURCES` gagne `'src/design-system/components/layout.css'` en dernier ; adapter le titre du test.
- [ ] **Step 2: Run** `npm test -- src/design-system` → FAIL.
- [ ] **Step 3: Implement** le tableau ci-dessus, `SOURCES`, et `layoutSection()` (id `ds-layout`, titre « Mise en page ») ajoutée **en dernier** dans `SECTIONS` : plusieurs tests prennent le premier `select` de la page. Exemple « Bénévoles (3) », « + Ajouter », Rechercher, Trier par, une liste de 3 noms. Utiliser le helper `field()` du catalogue, chaque `.ds-field` devant garder son erreur liée. `npm run tokens`.
- [ ] **Step 4: Documenter** dans `docs/design-system.md` : nouvelle partie « Mise en page et espacement » (la règle, le tableau, un markup minimal de section) ; variante `ds-field__row` ; emplacement de message (l. 122) ; panneau latéral (son contenu utilise `ds-sections` ou `ds-stack`, titres `h3`) ; lignes 254 et 258 du tableau des garde-fous.
- [ ] **Step 5: Run** `npm test -- src/design-system keycloak src/shell` → PASS.
- [ ] **Step 6: Commit** `feat(design-system): layout bricks (section, stack, toolbar, actions, field row)`.

### Task 3: Titres, lignes qui ouvrent, texte agrandi

**Files:**
- Modify: `src/design-system/base.css`, `components/{list,segmented,figures,stepper}.css`, `catalogue/catalogue.css`, `catalogue/catalogue.ts` (`listSection`), `docs/design-system.md`, `src/crew/adapters/ui/planning/VolunteersViewList.ts:98`, `DerouleView.ts:86`, `PostsViewList.ts:77`, `src/shell/adapters/ui/AppShell.ts:290`
- Test: `src/design-system/components/reflow.test.ts` (nouveau), `VolunteersViewList.test.ts`, `DerouleView.test.ts`, `CrewPlanningScreen.test.ts`, `AppShell.test.ts`, `AssignDrawer.test.ts`

**Interfaces — Produces:** `ds-list__item--open`, sur un `button` ou un `a` `ds-list__item` qui ouvre une fiche, un panneau ou une page.

- [ ] **Step 1: Write the failing tests.** `reflow.test.ts` (reprendre `body()` de `layout.test.ts`) vérifie ces règles exactes :

| Fichier | Sélecteur | Déclaration |
|---|---|---|
| `base.css` | `h1` / `h2` / `h3` | `font-size: var(--font-size-2xl)` / `(--font-size-xl)` / `(--font-size-lg)` |
| `base.css` | `h1, h2, h3` | `overflow-wrap: anywhere` |
| `segmented.css` | `ds-segmented` | `flex-wrap: wrap` |
| `list.css` | `.ds-list > li` | `flex-wrap: wrap` |
| `list.css` | `.ds-list__item` | `flex: 1 1 5rem` (garder `min-inline-size: 0`) |
| `list.css` | `.ds-list__actions` | `flex-wrap: wrap` |
| `list.css` | `.ds-list__item--open::after` | `content: ""` et `border-color: var(--color-text-muted)` |
| `figures.css` | `.ds-figures__item` | `flex: 1 1 auto` et `min-inline-size: min-content` |
| `stepper.css` | `ds-stepper` | `min-inline-size: 0` et `max-inline-size: 100%` |
| `stepper.css` | `.ds-stepper` et `.ds-stepper__controls` | `flex-wrap: wrap` (gap des contrôles : `--space-2`) |
| `catalogue.css` | `.ds-cat-swatches` / `.ds-cat-icons` | `minmax(min(100%, calc(var(--space-8) * 4)), 1fr)` / `* 3` |

  Écrans : `it('marks the rows that open something')` — les lignes de `VolunteersViewList`, `DerouleView`, `PostsViewList` (en-tête de poste) et « Administration » dans « Moi » ont la classe ; en lecture seule, aucune ; dans `AssignDrawer`, **aucune** : toucher un nom y affecte la personne, un chevron tromperait.
- [ ] **Step 2: Run** `npm test -- src/design-system src/crew src/shell` → FAIL sur ces seuls tests.
- [ ] **Step 3: Implement.** Chevron en CSS (deux bords pivotés, `--color-text-muted`, centré verticalement, place réservée par `padding-inline-end`), sans texte : rien n'est lu. Ne pas mettre `flex: 1 1 8rem` sur les lignes : « + Affecter » passerait à la ligne à 390 px. `npm run tokens`. Montrer la variante dans la section « Liste » du catalogue ; documenter la variante et les tailles de titres.
- [ ] **Step 4: Run** `npm test -- src/design-system src/crew src/shell keycloak` → PASS.
- [ ] **Step 5: Commit** `feat(design-system): heading sizes, opening rows, reflow with enlarged text`.

### Task 4: Administration en sections

**Files:**
- Modify: `src/admin/ui/AdminPanel.ts`, `AdminAccounts.ts:86,161-170`, `AdminEdition.ts:73-105`
- Test: les trois `*.test.ts` voisins

**Interfaces — Consumes:** `ds-sections`, `ds-section`, `ds-stack`, `ds-field__row`.

- [ ] **Step 1: Write the failing tests**
  - `AdminPanel.test.ts:83-84` : les quatre premiers enfants sont `['H1', 'ADMIN-ACCOUNTS', 'ADMIN-EDITION', 'SECTION']`, et `children[3].querySelector('h2')` a pour texte « Réinitialiser un module ».
  - `it('is a column of named sections')`, avec le panneau admin de ce même test :
```ts
expect(panel.classList.contains('ds-sections')).toBe(true)
const sections = [...panel.querySelectorAll(':scope > section.ds-section')]
expect(sections.map(s => document.getElementById(s.getAttribute('aria-labelledby')!)?.textContent))
  .toEqual(['Réinitialiser un module', 'Données personnelles'])
```
  - `it('opens each confirmation in the section of its button, one at a time')` :
```ts
const [reset, data] = [...panel.querySelectorAll('section.ds-section')]
button(panel, 'Réinitialiser Crew').click()
expect(reset.querySelector('.ds-list + .ds-notice-slot > .ds-notice h3')).not.toBeNull()
button(panel, 'Effacer les noms des participant·es').click()
expect(reset.querySelector('.ds-notice')).toBeNull()
expect(data.querySelectorAll('.ds-notice')).toHaveLength(1)
```
  - `AdminAccounts.test.ts`, `it('spaces its two sections like the page')` : l'hôte a `ds-sections` ; ses deux `section` ont `ds-section`.
  - `AdminEdition.test.ts`, `it('puts « Ajouter le jour » on the row of the date input, the error under it')` :
```ts
const row = view.querySelector('.ds-field > .ds-field__row')!
expect([...row.children].map(c => c.tagName)).toEqual(['INPUT', 'BUTTON'])
expect(row.nextElementSibling!.classList.contains('ds-field__error')).toBe(true)
expect(view.querySelector('section.ds-section > h2 + .ds-stack > .ds-list')).not.toBeNull()
expect(view.querySelector('label')!.textContent).toBe('Jour du festival')
```
    Dans ce fichier, `button(view, 'Ajouter')` devient `button(view, 'Ajouter le jour')` (`:33`, `:71`, `:151`).
- [ ] **Step 2: Run** `npm test -- src/admin` → FAIL.
- [ ] **Step 3: Implement.** `ds-sections` sur l'hôte de `AdminPanel` et de `AdminAccounts` (dans `connectedCallback`). Les deux groupes de `AdminPanel` deviennent des `section.ds-section[aria-labelledby]` (ids `${this.ids}-reset`, `${this.ids}-data`) contenant `h2`, `ul`, `div.ds-notice-slot`, enfants directs (`:98` et `:299` lisent `nextElementSibling`). `askConfirmation` reçoit son emplacement et vide l'autre ; titre de confirmation en `h3`. Textes, focus, ids `pending`/`granted` et `#edition` inchangés.
- [ ] **Step 4: Run** `npm test -- src/admin src/shell` → PASS.
- [ ] **Step 5: Commit** `feat(admin): page in sections, confirmation next to its button`.

### Task 5: Administration — dire ce qui se passe

**Files:** Modify `src/admin/ui/AdminAccounts.ts` (`connectedCallback`, `content()`), `src/admin/ui/AdminEdition.ts` (`add`, `row`, `save`, `notify`) ; Test : leurs `*.test.ts`.

**Interfaces:** `AdminEdition.notify` prend la signature `NotifyWithAction` de `AdminAccounts.ts` : `(message: string, action?: { label: string; run: () => void }) => void`.

- [ ] **Step 1: Write the failing tests**
  - `AdminAccounts`, `it('says it is loading until the accounts arrive')` : avec un `api.list()` en attente, l'hôte montre un seul `p[role="status"]` « Chargement des comptes… » ; il disparaît à la réponse, et aussi sur une erreur (le message d'erreur existant prend sa place).
  - `AdminEdition`, `it('says why nothing is added')`, `send` n'étant jamais appelé (remplace `:69`) :
```ts
button(view, 'Ajouter le jour').click()
expect(errorText(view)).toBe('Choisis une date.')
await add(view, '2026-07-04') // déjà dans editionDays
expect(errorText(view)).toBe('Ce jour est déjà dans la liste.')
expect(input(view).getAttribute('aria-invalid')).toBe('true')
expect(document.activeElement).toBe(input(view))
```
  - `it('a removed day can be put back')` : après le retrait du 4 juillet, `notify` reçoit « samedi 4 juillet 2026 retiré » et une action « Annuler » ; pendant ce temps `view.editionDays = ['2026-07-05', '2026-07-06']` ; `run()` envoie `{ dates: ['2026-07-04', '2026-07-05', '2026-07-06'] }`, puis `notify` reçoit « samedi 4 juillet 2026 remis ». Si l'envoi échoue : « samedi 4 juillet 2026 n'a pas pu être remis. », sauf `forbidden` (déjà annoncé par le shell). `:81` attend le nouveau message.
- [ ] **Step 2: Run** `npm test -- src/admin` → FAIL.
- [ ] **Step 3: Implement.** `errorText(view)` est un helper du test (texte de `.ds-field__error`). L'annulation part des jours du moment, sans doublon. Un ajout garde « Jours du festival enregistrés ».
- [ ] **Step 4: Run** `npm test -- src/admin src/shared` → PASS.
- [ ] **Step 5: Commit** `feat(admin): loading state, date errors, undo of a removed day`.

### Task 6: Crew — piles minimales

**Files:** Modify (et leur `*.test.ts`) sous `src/crew/adapters/ui/`, selon le tableau. `PostsViewList` et `PlanningFiltersBar` n'ont pas de fichier de test : vérifier leur classe dans `CrewPlanningScreen.test.ts`.

**Interfaces — Consumes:** `ds-stack`, `ds-actions`.

| Fichier | `ds-stack` sur | Autre |
|---|---|---|
| `planning/CrewPlanningScreen.ts` | hôte ; `planningPane` (`:195`) | |
| `planning/PlanningFiltersBar.ts`, `PostsViewList.ts`, `DerouleView.ts`, `BulkAddVolunteers.ts`, `CrewStatsView.ts`, `mySlots/OpenSlotsDrawer.ts` | hôte | |
| `planning/VolunteersViewList.ts` | hôte ; `addZone` (`:141`) | |
| `mySlots/MySlotsScreen.ts` | `content` (`:55`), **pas l'hôte** (`overlays` ferait un trou) | |
| `planning/PostDrawer.ts` (`:112`), `VolunteerDrawer.ts` (`:97`) | le div `content` | |
| `planning/AssignDrawer.ts` | hôte ; confirmation (`:190`) | ses deux boutons dans `ds-actions` |
| `planning/PresenceEditor.ts` | hôte ; groupe d'un jour (`:90`) ; plage (`:112`) | |
| `planning/slotForm.ts` (`:98`) | racine | ses deux boutons dans `ds-actions` |

- [ ] **Step 1: Write the failing tests** : dans chaque fichier de test, `it('stacks its content with the design-system gap')`, qui monte le composant avec le helper existant et vérifie `classList.contains('ds-stack')` sur chaque élément du tableau. Pour `AssignDrawer` et `slotForm`, vérifier aussi que « Annuler » a pour parent `.ds-actions`. Pour `MySlotsScreen`, vérifier que l'hôte n'a **pas** la classe.
- [ ] **Step 2: Run** `npm test -- src/crew` → FAIL sur ces seuls tests (celui sur l'hôte de `MySlotsScreen` est déjà vert : non-régression).
- [ ] **Step 3: Implement** : classes seulement, dans `connectedCallback` ou `build()`. Ne déplacer aucun élément : `CrewPlanningScreen.test.ts:65,151,165` dépendent de l'ordre des enfants.
- [ ] **Step 4: Run** `npm test -- src/crew` → PASS.
- [ ] **Step 5: Commit** `feat(crew): regular gaps between bricks`.

### Task 7: Fest — piles minimales

**Files:** Modify (et leur `*.test.ts`) sous `src/fest/adapters/ui/` :

| Fichier | `ds-stack` sur | Autre |
|---|---|---|
| `FestScreen.ts` | hôte (dans `build()`) ; `programmePane` (`:55`) | les deux `[role="status"]` restent ses enfants directs, dans l'ordre |
| `programme/ProgrammeFiltersBar.ts`, `programme/ProgrammeView.ts`, `entries/EntryCounter.ts` | hôte (`connectedCallback` / `build()`) | |
| `attendance/AttendanceView.ts` | hôte ; `content` (`:55`) | |
| `programme/ActivityDrawer.ts` (`:143`) | le div `content` | |
| `programme/activitySlotForm.ts` (`:139`) | racine | ses deux boutons dans `ds-actions` |
| `programme/RegisterInline.ts` (`:45`) | le `form` | |

**Interfaces — Consumes:** `ds-stack`, `ds-actions`.

- [ ] **Step 1: Write the failing tests**, même forme qu'en Task 6. En plus, pour `RegisterInline` : `it('leaves the homonym slot empty until a question is asked')` — le `div` de confirmation a `childNodes.length === 0` au montage et après « Annuler » (condition pour que la règle `:empty` le cache).
- [ ] **Step 2: Run** `npm test -- src/fest` → FAIL sur ces seuls tests (celui de l'emplacement vide est déjà vert : non-régression).
- [ ] **Step 3: Implement** : classes seulement. `FestScreen`, `EntryCounter` et `AttendanceView` ont un constructeur : ne rien y ajouter à `this`.
- [ ] **Step 4: Run** `npm test -- src/fest` → PASS.
- [ ] **Step 5: Commit** `feat(fest): regular gaps between bricks`.

### Task 8: Page de connexion Keycloak

**Files:**
- Modify dans `keycloak/themes/ludinator/login/` : `template.ftl`, `login.ftl`, `register.ftl`, `user-profile-commons.ftl`, `idp-review-user-profile.ftl`, `login-update-profile.ftl`, `login-idp-link-confirm.ftl`, `webauthn-register.ftl`, `webauthn-authenticate.ftl`, `error.ftl`, `info.ftl`, `theme.properties`, `resources/css/login.css`
- Create: `keycloak/themes/ludinator/login/logout-confirm.ftl`
- Test: `keycloak/theme.test.ts`

**Interfaces — Consumes:** `ds-stack`, `ds-stack--tight` (dans `ds.css` depuis la Task 2).

| Où | Classe |
|---|---|
| `template.ftl` `<main>` | `ds-page ds-stack kc-login__page` |
| `template.ftl` `<header>` | `ds-stack ds-stack--tight kc-login__header` |
| `ul` des fournisseurs (`login`, `register`) et `kcFormSocialAccountListClass` | `kc-login__providers ds-stack ds-stack--tight` |
| les `<form>` de `login`, `register`, `idp-review…`, `login-update-profile`, et `kcFormClass` (nouveau) | `ds-stack` |
| partout où il y a `kc-login__actions`, et `kcFormButtonsClass` | `ds-stack ds-stack--tight` (la classe `kc-login__actions` disparaît) |
| `user-profile-commons.ftl` `kc-login__group` | `ds-stack ds-stack--tight` |
| `webauthn-authenticate.ftl` `#kc-form-webauthn` | `ds-stack` |
| `webauthn-authenticate.ftl` `ul` / ses `li` | `kc-login__authenticators ds-stack` / `ds-stack ds-stack--tight` |
| `div` de `error.ftl`, `info.ftl` | `ds-stack` |

- [ ] **Step 1: Write the failing tests** dans `theme.test.ts` :
```ts
describe('spacing comes from the layout bricks', () => {
  const css = () => read(join(login, 'resources/css/login.css'))
  it('login.css declares no vertical margin but the list resets', () => {
    const margins = [...css().replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/margin[\w-]*:\s*([^;]+);/g)].map(m => m[1].trim())
    expect(margins.filter(value => value !== '0')).toEqual([])
  })
  it('the page, its forms and its button groups are stacks', () => {
    expect(template('template.ftl')).toContain('<main class="ds-page ds-stack kc-login__page">')
    for (const [name, id] of [['login.ftl', 'kc-form-login'], ['register.ftl', 'kc-register-form'],
      ['idp-review-user-profile.ftl', 'kc-idp-review-profile-form'], ['login-update-profile.ftl', 'kc-update-profile-form']]) {
      expect(template(name), name).toContain(`<form id="${id}" class="ds-stack"`)
    }
    for (const name of templates) expect(template(name), name).not.toContain('kc-login__actions')
  })
  it('its lists keep no gap of their own (login.css loads last and would win)', () => {
    for (const name of ['providers', 'authenticators']) expect(css()).not.toMatch(new RegExp(`\\.kc-login__${name}\\s*\\{[^}]*gap:`))
  })
  it('a form holding only hidden inputs takes no gap', () => {
    expect(css()).toMatch(/\.ds-stack > form:not\(:has\(:not\(\[type="hidden"\]\)\)\)\s*\{\s*display:\s*none/)
  })
  it('the sign-out page is ours: a stack with the message, the button and the way back', () => {
    const page = template('logout-confirm.ftl')
    expect(page).toContain('<div id="kc-logout-confirm" class="ds-stack">')
    for (const part of ['msg("logoutConfirmHeader")', 'name="session_code" value="${logoutConfirm.code}"', 'action="${url.logoutConfirmAction}"', 'name="confirmLogout"', 'msg("doLogout")', 'msg("backToApplication")']) expect(page).toContain(part)
  })
})
```
  Helpers déjà dans le fichier : `read(chemin complet)`, `template(nom)`, `templates`, `login`.
- [ ] **Step 2: Run** `npm test -- keycloak` → FAIL.
- [ ] **Step 3: Implement.**
  - `login.css` : retirer toutes les marges verticales, `kc-login__notice`, `kc-login__actions`, `kc-login__group` et la règle `#authenticateWebAuthnButton`. Retirer `display: grid` et `gap` de `kc-login__providers` et `kc-login__authenticators` : la pile les porte. Garder `padding-block` de la page, les remises à zéro de listes, les cibles de 44 px, le centrage. Ajouter la règle des formulaires cachés (commentaire : ils portent les données WebAuthn, un formulaire non affiché s'envoie quand même).
  - `logout-confirm.ftl` : d'après le parent 26.4 (`theme/base/login/logout-confirm.ftl` dans `keycloak-themes-26.4.7.jar`), mêmes `id`, `session_code`, `onsubmit`, et `logoutConfirm.skipLink` respecté ; `<button class="ds-button ds-button--primary ds-button--block">`.
  - `id` reste le premier attribut des formulaires, et `<label class="kc-login__option">` ne change pas (tests existants).
- [ ] **Step 4: Run** `npm test -- keycloak src/design-system` → PASS.
- [ ] **Step 5: Commit** `feat(keycloak): login pages spaced by the layout bricks, own sign-out page`.

### Task 9: Retirer les marges, poser la garde

**Files:**
- Modify: `src/design-system/base.css:16`, `components/{field,table,figures,bar-chart}.css`, `catalogue/catalogue.css`, `catalogue/catalogue.ts` (`section`, `liveValidationDemo`, `renderCatalogue`), `docs/design-system.md`, `docs/superpowers/deferred/2026-12-11-design-system-deferred.md`
- Test: `src/design-system/tokensOnly.test.ts`, `catalogue/catalogue.test.ts`

**Interfaces — Produces:** `outerVerticalMargins(css: string): string[]` (local au test) : les sélecteurs fautifs.

- [ ] **Step 1: Write the failing tests** dans `tokensOnly.test.ts` :
```ts
describe('no brick carries an outer vertical margin (layout bricks space what they hold)', () => {
  it('in the base, the components, the catalogue and the login layout', () => {
    const offenders = cssFiles(GUARDED).flatMap(f => outerVerticalMargins(readFileSync(f, 'utf8')).map(s => `${f}: ${s}`))
    expect(offenders).toEqual(['src/design-system/base.css: .ds-visually-hidden'])
  })
  it.each([
    ['.a { margin: 0 auto }', []], ['.a { margin-inline-start: auto }', []],
    ['.ds-x__y { margin-block-start: var(--space-2) }', []],
    ['.ds-x__y:empty { margin-block-start: calc(-1 * var(--space-1)) }', []],
    ['.a { margin-top: 1px }', ['.a']], ['.a { margin: calc(1px + 2px) 0 }', ['.a']],
    ['.a { margin: 0 0 var(--space-4) }', ['.a']],
    ['h1, p { margin: 0 0 var(--space-3) }', ['h1', 'p']],
    ['@media print { .a { margin-bottom: var(--space-1) } }', ['.a']],
    ['.ds-x__y > .ds-z { margin: var(--space-1) }', ['.ds-x__y > .ds-z']],
  ])('%s', (css, expected) => { expect(outerVerticalMargins(css)).toEqual(expected) })
})
```
  Règle : une déclaration est fautive si sa part verticale n'est pas `0` (`margin` : valeurs 1 et 3 ; `margin-top`, `margin-bottom`, `margin-block*`) **et** si le dernier composé du sélecteur ne contient pas `.ds-<brique>__<élément>`. Retirer les commentaires, lire les blocs les plus internes, traiter chaque sélecteur d'une liste, ne pas couper dans `calc()` / `var()`.
  - `catalogue.test.ts`, `it('is laid out with its own layout bricks')` : la racine a `ds-sections` ; chaque `section.ds-cat-section` a `ds-section` et, pour enfants directs, son `h2` puis une `.ds-stack`.
- [ ] **Step 2: Run** `npm test -- src/design-system/tokensOnly.test.ts src/design-system/catalogue` → FAIL, en listant `base.css`, `field`, `table`, `figures`, `bar-chart` et `catalogue.css`.
- [ ] **Step 3: Implement.** `h1, h2, h3, p`, `.ds-figures` (`<dl>`) et `.ds-bar-chart` (`<figure>`) passent à `margin: 0` : supprimer la règle ramènerait les marges du navigateur (garder `overflow-wrap` et les tailles de titres de la Task 3). `.ds-field` et `.ds-table-scroll` : supprimer la déclaration. Retirer les quatre marges de `catalogue.css`. `liveValidationDemo` utilise `ds-field__row`. `npm run tokens`.
- [ ] **Step 4: Documenter** : deux lignes au tableau des garde-fous (marges, rem) ; ajouter à « Ajouter une brique » : « aucune marge verticale externe : c'est le conteneur qui espace » ; marquer **résolu** le point différé « Conteneur d'erreur de champ toujours présent ».
- [ ] **Step 5: Run** `npm test`, `npm run test:server`, `npm run build` → tout PASS.
- [ ] **Step 6: Commit** `feat(design-system): bricks carry no outer margin, with a guard test`.

### Task 10: Vérification dans un vrai navigateur, puis démo

jsdom ne calcule pas la mise en page : les écarts réels se mesurent ici. Scripts dans un dossier temporaire hors dépôt (modèle et `playwright-core` : `/tmp/ludi-e2e`, à réinstaller s'il a disparu), jamais commités.

**Files:** aucun, sauf correction (test d'abord, puis commit `fix(…)`).

- [ ] **Step 1: Lancer** Keycloak **depuis le worktree** (il monte le thème) : `docker compose down` dans le dépôt principal si `ludinator-keycloak-1` y tourne, puis `KEYCLOAK_PORT=18080 docker compose -p ludinator up -d keycloak`, après avoir copié `.env.keycloak` et `secrets/` sans les afficher. Serveur Bun lancé depuis un dossier contenant une **copie** de `ludinator.db`, puis `npx vite --strictPort`. Tâches de fond avec `timeout: 7200000`.
- [ ] **Step 2: Mesurer** avec `getBoundingClientRect`, à 390 et 1280 px, tolérance 1 px :
  - `/admin.html` : 32 px entre sections, 8 px du titre au contenu, 16 px de la liste au champ ; « Ajouter le jour » et la date ont le même haut, sans puis avec une erreur affichée.
  - Crew (Postes, Bénévoles, Déroulé, panneaux poste, bénévole, affectation) et Fest (Programme, Compteur, Fréquentation, panneau d'activité) : aucun écart de 0 px ni de plus de 16 px entre deux briques visibles d'une même pile.
  - partout : `document.documentElement.scrollWidth <= clientWidth`, et aucun bouton ne recouvre le texte de sa ligne (aujourd'hui « Effacer les noms… » le fait à 390 px).
  - connexion et création de compte : 16 px entre champs, 8 px entre Discord et Google.
- [ ] **Step 3: Agrandir** : `html { font-size: 32px }` injecté à 390 px. Aucun défilement horizontal, ni de la page ni des panneaux, sur l'administration, tous les onglets Crew et Fest, la connexion et le catalogue ; la date reste lisible ; barre d'app et barre du bas lisibles ; sur Fréquentation, la boîte de chaque `text` du graphique (`getBoundingClientRect`) tient dans le svg et n'en chevauche pas une autre.
- [ ] **Step 4: Rejouer les passkeys** : `passkey.mjs` (ajout, connexion) et `passkey.mjs --cancel` → mêmes résultats qu'avant ; ouvrir la page de déconnexion Keycloak (`/realms/ludinator/protocol/openid-connect/logout` sans `id_token_hint`), vérifier et confirmer.
- [ ] **Step 5: Dérouler la tâche principale**, au doigt puis au clavier seul : ajouter un jour, le retirer, annuler ; ouvrir et annuler chaque confirmation ; affecter une personne. Puis provoquer chaque échec : date vide, jour en double, serveur coupé, comptes injoignables.
- [ ] **Step 6: Captures** en thème normal et fort contraste : administration, catalogue, connexion, Postes, Bénévoles, Programme.
- [ ] **Step 7: Démo** : laisser tourner, donner les adresses, et **attendre la validation** avant toute fusion et avant le plan de l'étape 2.
