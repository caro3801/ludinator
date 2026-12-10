# Suppression de Mioum et Design System — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Retirer complètement le module Mioum, puis construire le design system « Sobre » (tokens, deux thèmes, tests de contraste, briques, catalogue vivant) sans encore toucher aux écrans Crew/Fest.

**Architecture:** Le design system est un module partagé `src/design-system/`, organisé comme le reste du projet : du code pur et testé (contraste, tokens, génération CSS, préférence de thème) séparé des adapters (stockage `localStorage`, Web Components en light DOM, CSS). Les tokens sont définis en TypeScript (source unique), le CSS en est généré et committé ; un test garantit que le fichier généré est à jour et que chaque paire texte/fond respecte WCAG AA dans les deux thèmes.

**Tech Stack:** TypeScript strict, Web Components (light DOM), CSS custom properties, Vite 8, Vitest 4 + jsdom, axe-core (nouveau, dev), Bun pour les tests serveur.

**Spec:** `docs/superpowers/specs/2026-12-10-ux-redesign-design-system-design.md` (§4.1, §4.8, §4.9). Ce plan couvre les étapes 1 et 2 de §6. Hors de ce plan : la barre de navigation / onglets du shell (plan « shell »), le retrait de Bootstrap des écrans (fait écran par écran dans les plans Crew et Fest, quand chaque écran passe au design system), Keycloak.

## Global Constraints

- TDD strict : test rouge → code minimal → vert → commit. Aucun code de production sans test qui l'exige (sauf CSS pur, couvert par le catalogue + axe, et suppressions, couvertes par la suite existante).
- Architecture hexagonale : le code pur de `src/design-system/` (`a11y/`, `tokens/`, `theme/ThemePreference.ts`) n'importe ni DOM ni `localStorage`.
- **Ne jamais sortir du design system** : aucune couleur, taille ou rayon en dur dans un composant ou une page ; uniquement des tokens sémantiques `var(--…)`. Un besoin non couvert → on ajoute d'abord un token / une brique avec son test.
- Direction « Sobre » : fond clair, un seul accent indigo, typo système (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`).
- Deux thèmes : `normal` et `contrast` (fort contraste **clair** : noir sur blanc, bordures 2 px, liens soulignés, focus noir + halo jaune).
- Fort contraste : automatique via `prefers-contrast: more`, sauf si l'utilisateur a forcé `normal` ; bascule manuelle mémorisée dans `localStorage` clé `ludinator:theme` (`'auto' | 'normal' | 'contrast'`), appliquée par `data-theme` sur `<html>`.
- WCAG 2.2 AA : texte ≥ 4.5:1, éléments d'interface et focus ≥ 3:1, cibles ≥ 44 px (`--target-min: 44px`), stepper 52 px (`--target-large: 52px`), jamais d'info portée par la couleur seule, `prefers-reduced-motion` respecté.
- Préfixe des briques : éléments `ds-*`, classes CSS `ds-*` (BEM : `ds-button--primary`, `ds-list__item`).
- Libellés d'interface en français.
- Ne pas casser l'existant : `npm test`, `bun test src/server/`, `npm run type-check` et `npm run build` restent verts à chaque commit.
- Points d'arrêt : aux tâches marquées **CHECKPOINT**, s'arrêter, lancer l'app, montrer le résultat à l'utilisatrice et demander une relecture de code avant de continuer.

## Review Focus

1. **Un composant n'utilise que des tokens** — un `#hex`, `px` de couleur ou `rgb(` dans un CSS de brique passe inaperçu dans les tests unitaires ; Task 15 ajoute un test qui scanne `src/design-system/components/**/*.css` et refuse toute couleur littérale.
2. **Fort contraste forcé par l'utilisateur alors que l'OS ne le demande pas, et l'inverse** (`normal` forcé alors que l'OS demande `more`) — Task 5 teste les trois préférences × deux états OS via la règle CSS générée.
3. **Valeur `localStorage` corrompue ou inconnue** (`ludinator:theme = "dark"`) — Task 6 : retombe sur `'auto'` sans lever d'exception.
4. **Focus perdu à la fermeture du panneau latéral** (Escape ou bouton ✕) — Task 12 : le focus revient sur l'élément qui l'a ouvert.
5. **Toast « Annuler » cliqué après expiration ou deux toasts successifs** — Task 13 : l'action n'est appelée qu'une fois et jamais après disparition ; un nouveau toast remplace le précédent.

---

## Partie 1 — Suppression de Mioum

### Task 1: Retirer Mioum côté serveur et types partagés

**Files:**
- Delete: `src/server/mioum/` (tout le dossier)
- Modify: `src/server/CommandDispatcher.ts` (imports, `ModuleName`, projections, handlers)
- Modify: `src/server/CommandDispatcher.test.ts`, `src/server/EventStore.test.ts`, `src/server/adapters/handlers/AdminCommandHandler.test.ts`, `src/server/application/usecases/ResetModule.test.ts`
- Modify: `src/server/domain/events.ts` (union `module`, ré-export mioum)
- Modify: `src/shared/types.ts` (`ModuleName = 'crew' | 'fest'`, suppression `ProductId`, `TicketId`, `TicketLineId`)

**Interfaces:**
- Produces: `ModuleName = 'crew' | 'fest'` (utilisé par Task 2 et par tous les plans suivants).

- [ ] **Step 1: Réécrire les tests serveur pour ne plus utiliser Mioum, et ajouter le test de rejet**

Dans `CommandDispatcher.test.ts` : remplacer les commandes `mioum/CreateProduct` par `fest/CreateActivity` avec `{ name: 'Quiz', location: null }` (et `{ name: '' , location: null }` pour le cas d'erreur) ; le test de snapshot vérifie `fest` → `data.activities` vaut `[]`. Ajouter :

```ts
it('rejects the removed mioum module as unknown', async () => {
  // même harnais ws/clients que les autres tests du fichier
  await dispatcher.handle(ws, { id: 'cmd-x', module: 'mioum', action: 'CreateProduct', payload: {} }, clients)
  expect(JSON.parse(ws.sent[0])).toEqual({ id: 'cmd-x', ok: false, error: 'Unknown module: mioum' })
})
it('exposes snapshots for crew and fest only', () => {
  expect(dispatcher.snapshots().map(s => s.module).sort()).toEqual(['crew', 'fest'])
})
```

Dans `EventStore.test.ts` : remplacer `'mioum'` / `ProductCreated` par `'fest'` / `ActivityCreated`. Dans `AdminCommandHandler.test.ts` et `ResetModule.test.ts` : remplacer le cas `mioum` par `fest`.

- [ ] **Step 2: Lancer et constater l'échec**

Run: `bun test src/server/`
Expected: FAIL sur `rejects the removed mioum module as unknown` et `exposes snapshots for crew and fest only`.

- [ ] **Step 3: Supprimer `src/server/mioum/`, le câblage dans `CommandDispatcher.ts`, le ré-export dans `domain/events.ts`, et réduire `ModuleName` / l'union `module` à `'crew' | 'fest'`**

- [ ] **Step 4: Vérifier**

Run: `bun test src/server/ && npm run type-check`
Expected: tous les tests passent ; `type-check` peut encore échouer **uniquement** sur des fichiers de `src/mioum/` ou `src/client/WsClient.test.ts` (traités en Task 2).

- [ ] **Step 5: Commit**

```bash
git add -A src/server src/shared
git commit -m "refactor(server): remove mioum module"
```

### Task 2: Retirer Mioum côté client, build et documentation

**Files:**
- Delete: `src/mioum/`, `mioum.html`
- Modify: `index.html`, `update.html`, `fest.html`, `admin.html` (lien menu Mioum)
- Modify: `src/admin/ui/AdminPanel.ts:100` (option `mioum`)
- Modify: `src/client/WsClient.test.ts:73-80` (troisième commande → `crew`/`CreatePost` `{ name: 'Bar' }`, attendu `queue[2].module === 'crew'`)
- Modify: `vite.config.ts` (alias `@mioum`, input `mioum`), `vitest.config.ts` (alias `@mioum`), `bunfig.toml` (`{fest,crew}`), `Dockerfile:21`
- Modify: `README.md`, `AGENTS.md` (listes de modules)
- Create: `src/admin/ui/AdminPanel.test.ts`

**Interfaces:**
- Consumes: `ModuleName` de Task 1.

- [ ] **Step 1: Écrire le test de l'AdminPanel**

```ts
// @vitest-environment jsdom
vi.mock('../../client/WsClient', () => ({
  WsClient: vi.fn().mockImplementation(() => ({ send: vi.fn().mockResolvedValue({ status: 'ready' }) })),
}))
import './AdminPanel'

it('offers only crew and fest in the reset module select', async () => {
  localStorage.setItem('admin_authenticated', 'true')
  const el = document.createElement('admin-panel')
  document.body.appendChild(el)
  await vi.waitFor(() => expect(el.querySelector('#reset-module')).not.toBeNull())
  const values = [...el.querySelectorAll<HTMLOptionElement>('#reset-module option')].map(o => o.value)
  expect(values).toEqual(['crew', 'fest'])
})
```

- [ ] **Step 2: Lancer** — Run: `npx vitest run src/admin` — Expected: FAIL (`mioum` présent).

- [ ] **Step 3: Supprimer les fichiers et références listés ci-dessus.**

- [ ] **Step 4: Vérifier**

Run: `git grep -n -i mioum -- . ':!docs' ':!package-lock.json'` — Expected: aucune ligne.
Run: `npm test && bun test src/server/ && npm run type-check && npm run build` — Expected: tout vert, `dist/` sans `mioum.html`.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "refactor: remove mioum front-end, pages and build entries"
```

### Task 3: CHECKPOINT — démo et relecture

- [ ] Lancer `make dev`, montrer `/`, `/fest.html`, `/admin.html` : plus de lien Mioum, `/mioum.html` en 404.
- [ ] Lancer une relecture de code de la branche depuis le commit de spec (superpowers:requesting-code-review).
- [ ] Attendre la validation de l'utilisatrice avant la Partie 2.

---

## Partie 2 — Design system

Arborescence créée :

```
src/design-system/
  a11y/contrast.ts            # pur : ratio de contraste WCAG
  tokens/tokens.ts            # pur : primitives, thèmes sémantiques, paires à vérifier
  tokens/generateCss.ts       # pur : tokens → texte CSS
  tokens/tokens.generated.css # généré, committé
  theme/ThemePreference.ts    # pur : type + parsing de la préférence
  theme/ThemeStore.ts         # port
  theme/LocalStorageThemeStore.ts  # adapter
  theme/applyTheme.ts         # adapter DOM
  base.css                    # reset, typo, focus, utilitaires
  components/<brique>.css|.ts # une brique par fichier
  index.ts / index.css        # point d'entrée unique
scripts/generate-tokens.ts    # écrit tokens.generated.css
design-system.html            # catalogue (dev)
src/design-system/catalogue/catalogue.ts
docs/design-system.md
```

### Task 4: Calcul du contraste WCAG

**Files:**
- Create: `src/design-system/a11y/contrast.ts`, `src/design-system/a11y/contrast.test.ts`

**Interfaces:**
- Produces: `contrastRatio(foreground: string, background: string): number` (hex `#rgb` ou `#rrggbb`, arrondi à 2 décimales) ; `relativeLuminance(hex: string): number`.

- [ ] **Step 1: Tests**

```ts
expect(contrastRatio('#000000', '#ffffff')).toBe(21)
expect(contrastRatio('#ffffff', '#ffffff')).toBe(1)
expect(contrastRatio('#fff', '#000')).toBe(21)           // ordre et forme courte indifférents
expect(contrastRatio('#767676', '#ffffff')).toBe(4.54)   // gris AA de référence
expect(contrastRatio('#777777', '#ffffff')).toBe(4.48)   // juste sous AA
expect(() => contrastRatio('indigo', '#fff')).toThrow('Invalid hex color: indigo')
```

- [ ] **Step 2:** Run `npx vitest run src/design-system/a11y` — FAIL (module absent).
- [ ] **Step 3:** Implémenter selon WCAG 2.x (sRGB linéarisé : `c <= 0.04045 ? c/12.92 : ((c+0.055)/1.055)^2.4`, `L = 0.2126R + 0.7152G + 0.0722B`, ratio `(L1+0.05)/(L2+0.05)`).
- [ ] **Step 4:** Run — PASS.
- [ ] **Step 5:** `git commit -m "feat(design-system): WCAG contrast ratio"`

### Task 5: Tokens, thèmes et génération CSS

**Files:**
- Create: `src/design-system/tokens/tokens.ts`, `tokens.test.ts`, `generateCss.ts`, `generateCss.test.ts`, `tokens.generated.css`
- Create: `scripts/generate-tokens.ts`
- Modify: `package.json` (script `"tokens": "bun run scripts/generate-tokens.ts"`)

**Interfaces:**
- Consumes: `contrastRatio` (Task 4).
- Produces:
  - `type ThemeName = 'normal' | 'contrast'`
  - `type SemanticToken` = union des noms ci-dessous (sans `--`)
  - `tokens: { scale: Record<string, string>; themes: Record<ThemeName, Record<SemanticToken, string>> }`
  - `contrastPairs: ReadonlyArray<{ fg: SemanticToken; bg: SemanticToken; min: 4.5 | 3 }>`
  - `generateCss(t = tokens): string`

**Tokens sémantiques de couleur** (valeurs hex dans chaque thème) : `color-bg`, `color-surface`, `color-text`, `color-text-muted`, `color-border`, `color-border-strong`, `color-accent`, `color-accent-hover`, `color-on-accent`, `color-accent-subtle`, `color-accent-subtle-text`, `color-warning-bg`, `color-warning-text`, `color-success-bg`, `color-success-text`, `color-danger`, `color-on-danger`, `color-danger-subtle-text`, `color-focus`, `color-focus-halo`.
**Tokens d'échelle** (communs, sauf mention) : `space-1..8` (4, 8, 12, 16, 24, 32, 48, 64 px), `radius-sm/md/lg` (4, 8, 12 px), `font-family`, `font-size-xs/sm/md/lg/xl/2xl` (12, 14, 16, 18, 22, 28 px), `font-weight-regular/semibold/bold` (400, 600, 700), `line-height` 1.5, `border-width` (normal `1px`, contrast `2px` — par thème), `target-min` 44px, `target-large` 52px, `duration` 150ms.

Valeurs de départ « normal » issues de la maquette validée : bg `#f7f7f9`, surface `#ffffff`, text `#1d1d24`, text-muted `#5b5b68`, border `#e6e6ec`, accent `#4f46e5`, warning `#fef3c7`/`#92400e`, success `#dcfce7`/`#166534`. « contrast » : bg et surface `#ffffff`, text et muted `#000000`, border `#000000`, accent `#2a1fc9`, focus `#000000` + halo `#ffd400`. Le constructeur ajuste les autres teintes tant que les tests passent.

- [ ] **Step 1: Tests des tokens**

```ts
it.each(['normal', 'contrast'] as const)('%s theme defines every semantic token', theme => {
  expect(Object.keys(tokens.themes[theme]).sort()).toEqual(Object.keys(tokens.themes.normal).sort())
})
it.each(['normal', 'contrast'] as const)('%s theme meets every declared contrast pair', theme => {
  const failures = contrastPairs
    .map(p => ({ ...p, ratio: contrastRatio(tokens.themes[theme][p.fg], tokens.themes[theme][p.bg]) }))
    .filter(p => p.ratio < p.min)
  expect(failures).toEqual([])
})
it('declares the pairs the components rely on', () => {
  const ids = contrastPairs.map(p => `${p.fg}/${p.bg}`)
  expect(ids).toEqual(expect.arrayContaining([
    'color-text/color-bg', 'color-text/color-surface', 'color-text-muted/color-surface',
    'color-on-accent/color-accent', 'color-accent/color-surface', 'color-accent-subtle-text/color-accent-subtle',
    'color-warning-text/color-warning-bg', 'color-success-text/color-success-bg',
    'color-on-danger/color-danger', 'color-danger-subtle-text/color-surface',
    'color-border-strong/color-surface', 'color-focus/color-surface',
  ]))
})
```
(`border-strong` et `focus` avec `min: 3`, le reste `4.5`.)

- [ ] **Step 2: Tests de génération**

```ts
const css = generateCss()
expect(css).toContain(':root {')                         // normal + échelle
expect(css).toContain('--color-accent: #4f46e5;')
expect(css).toContain(':root[data-theme="contrast"] {')
expect(css).toContain('@media (prefers-contrast: more) {')
expect(css).toContain(':root:not([data-theme="normal"]) {') // auto suit l'OS, "normal" forcé l'emporte
// le fichier committé est à jour
expect(readFileSync('src/design-system/tokens/tokens.generated.css', 'utf8')).toBe(generateCss())
```

- [ ] **Step 3:** Run `npx vitest run src/design-system/tokens` — FAIL.
- [ ] **Step 4:** Implémenter `tokens.ts`, `generateCss.ts` (ordre stable, en-tête `/* Généré par npm run tokens — ne pas modifier */`), `scripts/generate-tokens.ts`, puis `npm run tokens`.
- [ ] **Step 5:** Run — PASS. Ajuster les teintes jusqu'à ce que les paires passent, sans baisser les seuils.
- [ ] **Step 6:** `git commit -m "feat(design-system): semantic tokens, two themes, generated CSS with contrast tests"`

### Task 6: Préférence de thème (port + adapters)

**Files:**
- Create: `src/design-system/theme/ThemePreference.ts`, `ThemeStore.ts`, `LocalStorageThemeStore.ts`, `applyTheme.ts` + tests `ThemePreference.test.ts`, `LocalStorageThemeStore.test.ts`, `applyTheme.test.ts`

**Interfaces:**
- Produces:
  - `type ThemePreference = 'auto' | 'normal' | 'contrast'`
  - `parseThemePreference(raw: string | null): ThemePreference` (inconnu/null → `'auto'`)
  - `interface ThemeStore { load(): ThemePreference; save(p: ThemePreference): void }`
  - `class LocalStorageThemeStore implements ThemeStore` (clé `ludinator:theme`, `constructor(storage: Storage = localStorage)`)
  - `applyTheme(root: HTMLElement, p: ThemePreference): void` (`auto` → retire `data-theme`, sinon `data-theme=p`)

- [ ] **Step 1: Tests**

```ts
expect(parseThemePreference('contrast')).toBe('contrast')
expect(parseThemePreference('dark')).toBe('auto')
expect(parseThemePreference(null)).toBe('auto')

localStorage.setItem('ludinator:theme', 'garbage')
expect(new LocalStorageThemeStore().load()).toBe('auto')
store.save('contrast'); expect(localStorage.getItem('ludinator:theme')).toBe('contrast')

applyTheme(html, 'contrast'); expect(html.dataset.theme).toBe('contrast')
applyTheme(html, 'auto'); expect(html.hasAttribute('data-theme')).toBe(false)
```

- [ ] **Step 2:** Run `npx vitest run src/design-system/theme` — FAIL.
- [ ] **Step 3:** Implémenter (`ThemePreference.ts` et `ThemeStore.ts` sans DOM ni `localStorage`).
- [ ] **Step 4:** Run — PASS.
- [ ] **Step 5:** `git commit -m "feat(design-system): theme preference port and adapters"`

### Task 7: Base CSS, point d'entrée et catalogue avec contrôle axe

**Files:**
- Create: `src/design-system/base.css` (reset léger, `font-family`, couleurs de base, `:focus-visible` = `outline: 3px solid var(--color-focus); box-shadow: 0 0 0 6px var(--color-focus-halo)`, `.ds-visually-hidden`, `@media (prefers-reduced-motion: reduce)` → durées à 0)
- Create: `src/design-system/index.css` (importe `tokens.generated.css`, `base.css`, puis chaque `components/*.css`), `src/design-system/index.ts` (importe `index.css` et chaque brique, exporte `initTheme(store?: ThemeStore): void` = `applyTheme(document.documentElement, store.load())`)
- Create: `design-system.html` (`lang="fr"`, non ajouté aux `input` de build), `src/design-system/catalogue/catalogue.ts`, `catalogue.test.ts`
- Modify: `package.json` (devDependency `axe-core`)

**Interfaces:**
- Consumes: Tasks 5–6.
- Produces: `renderCatalogue(root: HTMLElement): void` ; chaque tâche suivante ajoute une section `<section aria-labelledby="…"><h2>…</h2>…</section>` montrant tous les états de sa brique. Le catalogue a un sélecteur de thème (Auto / Normal / Fort contraste) qui appelle `applyTheme` et `store.save`.

- [ ] **Step 1: Test**

```ts
import axe from 'axe-core'
it('catalogue has no axe violations', async () => {
  renderCatalogue(document.body)
  const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } }) // couvert par Task 5
  expect(res.violations.map(v => v.id)).toEqual([])
})
it('shows every semantic colour token as a labelled swatch', () => {
  renderCatalogue(document.body)
  expect(document.querySelectorAll('[data-token]')).toHaveLength(Object.keys(tokens.themes.normal).length)
})
```

- [ ] **Step 2:** Run `npx vitest run src/design-system/catalogue` — FAIL.
- [ ] **Step 3:** Implémenter base, entrée, catalogue (section « Couleurs » + « Typographie » + sélecteur de thème).
- [ ] **Step 4:** Run — PASS ; `npm run build` vert.
- [ ] **Step 5:** `git commit -m "feat(design-system): base styles, entry point and living catalogue"`

### Task 8: CHECKPOINT — démo des tokens et des thèmes

- [ ] `make dev`, ouvrir `http://localhost:5173/design-system.html`, montrer les deux thèmes, la bascule manuelle et le mode auto (émulation `prefers-contrast` dans les DevTools).
- [ ] Relecture de code (Tasks 4–7).
- [ ] Attendre la validation.

### Task 9: Icônes

**Files:** Create `src/design-system/components/icons.ts`, `DsIcon.ts`, `DsIcon.test.ts`; section catalogue.

**Interfaces:**
- Produces: `type IconName = 'plus' | 'minus' | 'close' | 'edit' | 'trash' | 'copy' | 'check' | 'warning' | 'user' | 'chevron-down' | 'undo'` ; `<ds-icon name="…" label="…">` (SVG inline 24×24, `stroke="currentColor"`).

- [ ] **Step 1: Tests** — avec `label` : le SVG a `role="img"` et `aria-label="Supprimer"` ; sans `label` : `aria-hidden="true"` ; `name` inconnu : rien n'est rendu et `console.warn` est appelé ; changer l'attribut `name` re-rend.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter (tracés simples, libres de droits, dessinés à la main). **Step 4:** PASS (+ test axe du catalogue). **Step 5:** `git commit -m "feat(design-system): ds-icon"`

### Task 10: Bouton et champ de formulaire (CSS)

**Files:** Create `src/design-system/components/button.css`, `field.css`; sections catalogue ; tests dans `catalogue.test.ts`.

Classes : `ds-button` + `--primary | --secondary | --danger | --ghost`, `--icon` (carré, `min-width/min-height: var(--target-min)`, exige un nom accessible), `--block` ; `ds-field`, `ds-field__label`, `ds-field__input`, `ds-field__hint`, `ds-field__error` (préfixé d'une icône `warning`, relié par `aria-describedby`, input `aria-invalid="true"`). En thème `contrast` : bordures `var(--border-width)`, boutons secondaires et liens soulignés.

- [ ] **Step 1: Tests** — catalogue : chaque `.ds-button--icon` a un nom accessible (`aria-label` ou `ds-icon[label]`) ; chaque `.ds-field__input[aria-invalid="true"]` a un `aria-describedby` pointant vers un `.ds-field__error` existant ; axe sans violation.
- [ ] **Step 2:** FAIL. **Step 3:** CSS + exemples catalogue (tous variants, désactivé, focus, erreur). **Step 4:** PASS. **Step 5:** `git commit -m "feat(design-system): button and field"`

### Task 11: Badge d'état et stepper

**Files:** Create `components/DsStatus.ts`, `DsStatus.test.ts`, `status.css`, `DsStepper.ts`, `DsStepper.test.ts`, `stepper.css`; sections catalogue.

**Interfaces:**
- `<ds-status tone="warning|success|danger|neutral">⚠ 1 / 3</ds-status>` : rend l'icône du ton (`warning`, `check`, `close`, aucune) + le texte enfant ; `tone` inconnu → `neutral`.
- `<ds-stepper label="Adultes" value="1" min="0" max="99">` : propriété `value: number` ; boutons `−`/`+` de `var(--target-large)` avec `aria-label="Diminuer Adultes"` / `"Augmenter Adultes"` ; valeur affichée dans un `<output aria-live="polite">` ; émet `change` (`CustomEvent<{ value: number }>`, `bubbles: true`) ; bouton désactivé aux bornes ; flèches haut/bas sur le groupe.

- [ ] **Step 1: Tests** — status : le texte est présent et une icône est rendue pour `warning`/`success`/`danger` (info jamais portée par la seule couleur). Stepper : clic `+` → `value === 2` et un `change` avec `{ value: 2 }` ; à `min` le bouton `−` est `disabled` et un clic n'émet rien ; `value` hors bornes est ramenée dans `[min, max]` ; `ArrowUp` incrémente.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS. **Step 5:** `git commit -m "feat(design-system): status badge and stepper"`

### Task 12: Liste d'éléments et panneau latéral

**Files:** Create `components/list.css`, `DsDrawer.ts`, `DsDrawer.test.ts`, `drawer.css`; sections catalogue.

**Interfaces:**
- Liste (CSS) : `ds-list`, `ds-list__item` (zone cliquable ≥ `--target-min`), `ds-list__title`, `ds-list__meta`, `ds-list__actions`, `ds-list__add` (« + Nouveau… »).
- `<ds-drawer heading="Bar">…</ds-drawer>` : enveloppe un `<dialog>` avec `aria-labelledby` vers le titre, bouton fermer (`ds-icon close label="Fermer"`) ; méthodes `open(opener?: HTMLElement): void`, `close(): void` ; événement `close` ; à la fermeture (bouton, Escape via `cancel`, ou `close()`) le focus revient à `opener`. CSS : à droite, largeur `min(28rem, 100vw)` ; plein écran sous 40rem.

- [ ] **Step 1: Tests** — `open(btn)` → `dialog.open === true` ; titre lié via `aria-labelledby` ; événement `cancel` sur le dialog → fermé et `document.activeElement === btn` ; clic sur Fermer → idem ; `close()` deux fois n'émet qu'un `close`. (jsdom : stubber `HTMLDialogElement.prototype.showModal/close` dans le test s'ils manquent.)
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS. **Step 5:** `git commit -m "feat(design-system): list and drawer"`

### Task 13: Toast avec action « Annuler »

**Files:** Create `components/DsToaster.ts`, `DsToaster.test.ts`, `toast.css`; section catalogue.

**Interfaces:**
- `<ds-toaster>` (un par page) avec région `role="status"` `aria-live="polite"` ; méthode `show(opts: { message: string; actionLabel?: string; onAction?: () => void; durationMs?: number }): void` (défaut `durationMs = 5000`) ; un nouvel appel remplace le toast courant ; clic sur l'action → `onAction()` une seule fois puis fermeture.

- [ ] **Step 1: Tests (fake timers)** — `show({ message: 'Poste supprimé', actionLabel: 'Annuler', onAction })` → texte présent dans la région live ; clic → `onAction` appelé 1 fois, toast retiré ; après 5000 ms sans clic → retiré, `onAction` jamais appelé ; deux `show` successifs → un seul toast visible, l'action du premier n'est plus déclenchable.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS. **Step 5:** `git commit -m "feat(design-system): toast with undo action"`

### Task 14: Contrôle segmenté (choix de vue)

**Files:** Create `components/DsSegmented.ts`, `DsSegmented.test.ts`, `segmented.css`; section catalogue.

**Interfaces:**
- `<ds-segmented label="Vue" value="todo">` avec enfants `<button value="todo">À compléter</button>…` ; `role="radiogroup"` + `aria-label`, boutons `role="radio"` `aria-checked` ; un seul `tabindex="0"` (roving) ; flèches gauche/droite déplacent la sélection et le focus (avec bouclage) ; émet `change` `CustomEvent<{ value: string }>`.

- [ ] **Step 1: Tests** — état initial selon `value` ; clic → `aria-checked` mis à jour + `change` ; `ArrowRight` sur le dernier → premier ; `value` inexistante → premier sélectionné.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS. **Step 5:** `git commit -m "feat(design-system): segmented control"`

### Task 15: Garde-fou « tokens uniquement », documentation et règles

**Files:** Create `src/design-system/tokensOnly.test.ts`, `docs/design-system.md`; Modify `AGENTS.md` (section Design system + commandes réelles : `npm test`, `npm run test:server`, `npm run tokens`, catalogue `/design-system.html`).

- [ ] **Step 1: Test**

```ts
it('component and base CSS use only design tokens for colours', () => {
  const offenders = cssFiles(['src/design-system/base.css', 'src/design-system/components'])
    .flatMap(f => lines(f).filter(l => /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i.test(l)).map(l => `${f}: ${l.trim()}`))
  expect(offenders).toEqual([])
})
```

- [ ] **Step 2:** Run — doit passer ; s'il échoue, remplacer les valeurs par des tokens (ajouter le token dans `tokens.ts` + paire de contraste si besoin, `npm run tokens`).
- [ ] **Step 3:** Écrire `docs/design-system.md` : principes (Sobre, accessibilité AA, info jamais par la couleur seule), liste des tokens et leur usage, chaque brique (quand l'utiliser, markup minimal, attributs a11y obligatoires), thèmes et bascule, règle « jamais hors design system », procédure d'ajout d'un token ou d'une brique (test d'abord, paire de contraste, section catalogue).
- [ ] **Step 4:** Run `npm test && bun test src/server/ && npm run type-check && npm run build` — tout vert.
- [ ] **Step 5:** `git commit -m "docs(design-system): usage rules and tokens-only guard"`

### Task 16: CHECKPOINT — démo du catalogue complet et relecture de branche

- [ ] `make dev`, parcourir `/design-system.html` dans les deux thèmes, au clavier uniquement, et sur une largeur téléphone (DevTools).
- [ ] Relecture de code de toute la branche (superpowers:requesting-code-review).
- [ ] Attendre la validation avant d'écrire le plan suivant (shell d'app et navigation).
