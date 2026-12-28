# Tri en icône et filtres redessinés : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dans Crew et Fest, les jours forment un seul bloc, « À compléter » porte son nombre dans une pastille, et le tri est une icône qui ouvre un menu.

**Architecture:** Les briques visuelles et le composant `ds-menu` entrent d'abord dans le design system. Le bloc de jours et la recherche, communs à Crew et Fest, vont dans `src/shared/ui/`. Les deux barres les assemblent ensuite sans changer leurs événements : aucune règle de filtre, de tri ou de mémorisation ne bouge, rien côté serveur.

**Tech Stack:** Web Components TypeScript, CSS du design system, icônes Phosphor, Vitest + jsdom, playwright-core hors dépôt.

**Spec:** `docs/superpowers/specs/2026-12-28-sort-menu-filters-design.md`

## Global Constraints

- TDD strict : test rouge, code minimal, test vert, commit. Textes en français ; ni « — » ni « · » comme séparateur.
- Design system seul : aucun attribut `style`, aucune couleur, écart ou `z-index` en dur ; cibles d'au moins `--target-min` (2.75rem).
- Le design system n'importe rien de `src/shared/` ; Fest n'importe rien de `src/crew/`.
- L'état actif ne repose jamais sur la couleur seule ; contraste élevé (`data-theme="contrast"` et `prefers-contrast: more`) et `forced-colors` couverts.
- Événements inchangés : `filters-change` (mêmes détails), `sort-change` (`{ value }`). `focusSearch()` inchangé.
- Un état reçu ne reconstruit ni les jours (sauf si leur liste change), ni le champ, ni un menu ouvert ; le focus reste en place.
- `npm run keycloak-theme` après toute modification de `layout.css` ; le fichier généré est dans le même commit.
- `npm test`, jamais `npx vitest`. Ne jamais toucher `VIBE.md`, `ludinator.db`, `.env.keycloak`, `secrets/*`. Pas de fusion ni de push sans demande explicite.

## Choix faits dans ce plan

1. L'icône de tri colorée porte aussi une **barre en bas**, comme les jours actifs : la couleur ne suffit pas.
2. Le menu n'a **pas d'ombre**, seulement une bordure : le design system n'a pas de token d'ombre.
3. Le tri par défaut est la **première option** du menu : `ds-menu` se colore dès que le choix n'est pas le premier.

## Review Focus

1. **Un état arrive pendant que le menu est ouvert** : il reste ouvert, focus au même endroit (Task 2, Task 3).
2. **On ouvre le menu puis on passe en Déroulé** : le menu est fermé au retour dans Postes (Task 2).
3. **Écran de 20rem, texte agrandi, ou liste vide en bas de page** : le menu reste entier et atteignable, pas caché par la barre du bas (Task 5).
4. **Festival de plus de trois jours, ou Fréquentation avec beaucoup de jours** : le bloc passe à la ligne sans déborder, séparateurs intacts (Task 1, Task 5).
5. **Échap dans un menu placé dans un panneau** : ferme le menu, pas le panneau (Task 2).

---

### Task 1: Briques visuelles : jours joints, pastille, recherche

**Files:**
- Modify: `src/design-system/components/chip.css`, `layout.css`, `icons.ts`, `src/design-system/index.css`
- Create: `src/design-system/components/search.css`
- Modify: `src/design-system/catalogue/catalogue.ts`, `docs/design-system.md`, `keycloak/themes/ludinator/login/resources/css/ds.css` (généré)
- Test: `src/design-system/catalogue/catalogue.test.ts`, `src/design-system/components/layout.test.ts`, `reflow.test.ts`

**Interfaces:**
- Produces (classes) : `.ds-chips--joined` (sur `.ds-chips`), `.ds-chip__count` (dans `.ds-chip`), `.ds-search` (contient `ds-icon[name="search"]` puis `input.ds-field__input`), `.ds-toolbar__search` (contient `.ds-search` et, au besoin, `ds-menu`).
- Produces (icônes) : `search` (`magnifying-glass.svg`), `sort` (`arrows-down-up.svg`).

- [ ] **Step 1: Tests rouges.** Remplacer les attentes de la puce pressée pleine (`catalogue.test.ts`, « Puce de filtre » et « chip.css ») et ajouter :

```ts
expect(css).toMatch(ruleSetting('.ds-chip[aria-pressed="true"]', 'background-color:\\s*var\\(--color-accent-subtle\\)'))
expect(css).toMatch(ruleSetting('.ds-chip[aria-pressed="true"]', 'color:\\s*var\\(--color-accent-subtle-text\\)'))
expect(css).toMatch(ruleSetting('.ds-chip[aria-pressed="true"]', 'font-weight:\\s*var\\(--font-weight-bold\\)'))
expect(css).toMatch(ruleSetting('.ds-chip--warning[aria-pressed="true"]', 'background-color:\\s*var\\(--color-warning-bg\\)'))
expect(css).toMatch(/@media \(forced-colors: active\)/)
// catalogue : jours joints, pastille, aucune icône dans les puces
expect(section.querySelector('.ds-chips--joined[role="group"][aria-label="Jours"]')).not.toBeNull()
expect(section.querySelector('.ds-chip--warning .ds-chip__count')!.textContent).toBe('3')
expect(section.querySelector('.ds-chip ds-icon')).toBeNull()
// layout
expect(document.querySelector('.ds-toolbar > .ds-toolbar__search > .ds-search > input[type="search"]')).not.toBeNull()
```

  Dans `reflow.test.ts` : `.ds-chips--joined` a `gap: var(--border-width)` ; `.ds-toolbar__search` a `flex: 1 1 16rem` et `min-inline-size: 0` ; `.ds-search` a `min-inline-size: 0`.
- [ ] **Step 2:** `npm test -- src/design-system` : ces tests échouent.
- [ ] **Step 3: CSS.** Pressée : fond clair, gras, barre plate en bas (couche de fond, comme `ds-segmented`), soulignée en contraste élevé, vraie bordure en `forced-colors`. `.ds-chip--warning` au repos : même fond blanc qu'une puce ; pressée : jaune et barre `--color-warning-text`. `.ds-chip__count` : `--color-warning-bg` / `--color-warning-text`, inversés quand la puce est pressée. `.ds-chips--joined` : mêmes règles de cadre, séparateurs, rognage et focus que `ds-segmented`. `.ds-toolbar > .ds-chips` perd `flex-basis: 100%`. Texte du champ (`::placeholder`) en `--color-text-muted`, `opacity: 1`. La loupe est décorative et ne capte pas les clics.
- [ ] **Step 4:** Catalogue, `docs/design-system.md` (« Puce de filtre », nouvelle « Recherche », barre d'outils), `npm run keycloak-theme`.
- [ ] **Step 5:** `npm test -- src/design-system` et `npm run type-check` : verts.
- [ ] **Step 6:** Commit `feat(design-system): joined day chips, count badge and search field`.

### Task 2: Composant `ds-menu`

**Files:**
- Create: `src/design-system/components/DsMenu.ts`, `menu.css`, `DsMenu.test.ts`
- Modify: `src/design-system/index.ts`, `index.css`, `catalogue/catalogue.ts`, `catalogue/catalogue.test.ts`, `docs/design-system.md`

**Interfaces:**
- Consumes: icônes `sort` et `check`.
- Produces: `class DsMenu extends HTMLElement`, balise `ds-menu`, attributs `label` et `icon` ; `options: ReadonlyArray<{ value: string; label: string }>` (accesseur) ; `value: string` (accesseur) ; `readonly open: boolean`. Émet `change` (`detail: { value }`, `bubbles: true`) seulement si le choix change.

- [ ] **Step 1: Tests rouges**, un par comportement :

```ts
it('names the button with the label and the current choice', …)
//   aria-label et title === 'Trier par : Nom (A → Z)', aria-haspopup === 'menu', aria-expanded === 'false'
it('opens on click, Enter, Space and ArrowDown, with the focus on the current choice', …)
it('is a named menu of menuitemradio, the current one checked with the check icon', …)
it('ArrowDown and ArrowUp go round, Home and End reach the ends', …)
it('choosing closes, focuses the button and emits change once', …)        // detail { value: 'todo' }
it('choosing the current choice closes without change', …)
it('Escape closes without change, focuses the button, and does not reach the parent', …) // écouteur keydown du parent non appelé
it('Tab or a press outside closes, without taking the focus back', …)
it('the same options or a new value while open keep the menu open, its items and the focus', …)
it('other options while open, hidden, or removal from the page close it', …)
it('data-active is set only when the choice is not the first option', …)
it('has no style attribute and no axe violation, closed and open', …)
```
- [ ] **Step 2:** `npm test -- src/design-system/components/DsMenu.test.ts` : échec, module absent.
- [ ] **Step 3:** Écrire `DsMenu` sur le modèle de `DsSegmented`. L'écouteur `pointerdown` du document n'existe que menu ouvert et part dans `disconnectedCallback`. `hidden` est dans `observedAttributes`.
- [ ] **Step 4:** `menu.css` : bouton carré `--target-min`, même bordure que le champ ; `[data-active]` : fond clair, couleur accent et barre en bas. Liste en `position: absolute`, alignée sur la fin du bouton, `z-index: var(--z-overlay)`, `max-inline-size: calc(100vw - 2 * var(--space-4))`, libellés qui passent à la ligne, choix de hauteur `--target-min`. Vérifier ces règles dans `catalogue.test.ts`.
- [ ] **Step 5:** Section « Menu » du catalogue (fermé, et choix actif) ; dans « Mise en page », `ds-menu` remplace le `select` « Trier par » ; entrée dans `docs/design-system.md`.
- [ ] **Step 6:** `npm test -- src/design-system` et `npm run type-check` : verts.
- [ ] **Step 7:** Commit `feat(design-system): ds-menu, an icon button that opens a menu of choices`.

### Task 3: Briques communes et barre de Crew

**Files:**
- Create: `src/shared/ui/filters.ts`, `src/shared/ui/filters.test.ts`
- Modify: `src/crew/adapters/ui/planning/PlanningFiltersBar.ts`
- Test: `src/crew/adapters/ui/planning/CrewPlanningScreen.test.ts`

**Interfaces:**
- Consumes: classes de la Task 1, `DsMenu` de la Task 2, `shortDay` de `src/shared/edition/shortDay.ts`.
- Produces:

```ts
export interface DayChips { root: HTMLElement; sync(names: readonly string[], pressed: ReadonlySet<string>): void }
export function dayChips(onChange: (days: ReadonlySet<string>) => void): DayChips
export interface SearchBox { root: HTMLElement; input: HTMLInputElement }
export function searchBox(name: string, placeholder: string, onInput: (text: string) => void): SearchBox
```

- [ ] **Step 1: Tests rouges de `filters.ts`** : groupe `Jours` avec `.ds-chips--joined`, « Sam » nommé « Samedi », aucune icône ; caché sans jour ; un clic donne l'ensemble avec ou sans le jour ; mêmes boutons et focus gardé si la liste ne change pas ; `searchBox` : `type="search"`, `aria-label` = `name`, `placeholder`, loupe, `onInput` avec le texte.
- [ ] **Step 2:** Les lancer (échec), écrire `filters.ts`, les relancer (verts).
- [ ] **Step 3: Tests rouges de Crew** : adapter `chip()` et `menu()` de `CrewPlanningScreen.test.ts`, puis :

```ts
expect(todo.textContent).toBe('À compléter 5')
expect(todo.querySelector('.ds-chip__count')!.textContent).toBe('5')
expect(todo.querySelector('ds-icon')).toBeNull()
expect(menu(screen).options.map(o => o.label)).toEqual(['Nom (A → Z)', "À compléter d'abord"])
expect(menu(screen).previousElementSibling!.classList.contains('ds-search')).toBe(true)
showVue(screen, 'deroule'); expect(menu(screen).hidden).toBe(true)
```

  Garder les scénarios existants : tri mémorisé, quatre tris de Bénévoles, jours et « À compléter » cachés dans Bénévoles, tri affiché avant le premier état. Celui du menu ouvert vérifie maintenant : ouvert, focus sur « À compléter d'abord », nouvel état reçu, toujours ouvert et focus inchangé. Après un choix, le focus est sur le bouton du menu.
- [ ] **Step 4:** Lancer (échec), puis assembler la barre : jours, « À compléter », `.ds-toolbar__search` (recherche puis `ds-menu` `label="Trier par"` `icon="sort"`). Supprimer `setChip`, le `select` et ses champs privés. `change` de `ds-menu` ne sort pas de la barre ; seul `sort-change` en sort.
- [ ] **Step 5:** `npm test -- src/crew src/shared` et `npm run type-check` : verts.
- [ ] **Step 6:** Commit `feat(crew): sort behind an icon, joined days and « À compléter » with its count`.

### Task 4: Fest : programme et fréquentation

**Files:**
- Modify: `src/fest/adapters/ui/programme/ProgrammeFiltersBar.ts`, `src/fest/adapters/ui/attendance/AttendanceView.ts`
- Test: `ProgrammeFiltersBar.test.ts`, `AttendanceView.test.ts`

**Interfaces:**
- Consumes: `dayChips`, `searchBox` de la Task 3 ; `.ds-chips--joined`.

- [ ] **Step 1: Tests rouges** : programme : `input` nommé « Rechercher une personne ou une activité », `placeholder` « Personne ou activité », jours joints sans icône, aucun `ds-menu`. Fréquentation : groupe `.ds-chips--joined`, un seul jour pressé, sans icône, libellés « Sam 4 » et « (hors festival) » inchangés.
- [ ] **Step 2:** `npm test -- src/fest` : échec.
- [ ] **Step 3:** Utiliser `dayChips` et `searchBox` dans la barre du programme ; dans `AttendanceView`, ajouter la classe et retirer la coche (ses jours ont une date et un choix unique : pas `dayChips`).
- [ ] **Step 4:** `npm test -- src/fest` et `npm run type-check` : verts.
- [ ] **Step 5:** Commit `feat(fest): joined days and search field with its icon`.

### Task 5: Vérification dans le navigateur et démo

**Files:** scripts dans `.superpowers/e2e/ludi-e2e/sort-filters/` (hors git), sur une copie de la base.

- [ ] **Step 1:** `npm test -- --shard=1/2` et `--shard=2/2`, `npm run test:server`, `npm run build` : tout vert.
- [ ] **Step 2:** Chrome, à 20, 22.5, 24.375 et 80rem de large, thème normal et contraste élevé, sur Postes, Bénévoles, Déroulé, Programme et Fréquentation : aucun défilement horizontal ; à 24.375rem en thème normal, jours et « À compléter » (nombre à deux chiffres) sur une ligne, recherche et tri sur la suivante ; à 80rem, tout sur une ligne.
- [ ] **Step 3:** Menu ouvert dans les mêmes tailles, texte à 200 %, et liste vide : entièrement visible, au-dessus de la barre du bas ; tour complet au clavier.
- [ ] **Step 4:** Regarder les captures, corriger (test d'abord), puis relecture indépendante de toute la branche.
- [ ] **Step 5:** Démo locale à l'utilisatrice. Fusion et push seulement après son accord.
