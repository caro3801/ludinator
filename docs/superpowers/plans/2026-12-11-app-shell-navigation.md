# Shell d'app et navigation — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer les barres Bootstrap des pages par un shell commun construit avec le design system : onglets Crew | Fest, barre d'onglets en bas sur téléphone, libellé d'édition unique, menu « Moi » avec la bascule de thème et l'indicateur hors ligne.

**Architecture:** Nouveau module `src/shell/` en hexagonal : `domain/` pur (modèle de navigation, libellé de connexion), `ports/` (source d'état de connexion, satisfaite par `WsClient` existant), `adapters/ui/` (Web Component `<app-shell>`). Les briques visuelles manquantes (barre d'app, onglets, barre du bas, icônes) sont d'abord ajoutées au design system avec catalogue et tests. Les pages gardent Bootstrap pour leur contenu (retiré écran par écran dans les plans Crew/Fest) mais perdent leur navbar et leur bandeau hors ligne.

**Tech Stack:** TypeScript strict, Web Components light DOM, design system `src/design-system/`, Vite 8, Vitest + jsdom, Bun.

**Spec:** `docs/superpowers/specs/2026-12-10-ux-redesign-design-system-design.md` §4.3 (shell et navigation), §4.8–4.9 (design system, accessibilité). Règles de travail : `AGENTS.md`, `docs/design-system.md`.

## Global Constraints

- TDD strict : test rouge capturé → code minimal → vert → commit. Chaque commit vert : `npm test`, `bun test` (racine, = CI), `npm run type-check`, `npm run build`.
- Hexagonal : `src/shell/domain/**` et `src/shared/edition.ts` sans DOM, sans `window`, sans `localStorage`.
- **Ne jamais sortir du design system** : le shell n'utilise que des briques et tokens du DS ; tout besoin visuel nouveau est d'abord ajouté au DS (test, catalogue, doc). Aucun style inline, aucune couleur/taille/z-index littérale (les garde-fous `tokensOnly.test.ts` couvrent tout `src/design-system/**/*.css` ; le CSS du shell vit donc dans le DS).
- WCAG 2.2 AA : navigation au clavier, `aria-current="page"` sur l'onglet actif, cibles ≥ `--target-min`, focus visible, libellés en français.
- Édition : **un seul libellé et une seule constante**, identifiant `edition-2026`, libellé « Édition 2026 » (spec §4.3).
- Onglets : **Crew | Fest** toujours visibles en haut (plus de menu déroulant) ; sur téléphone (`max-width: 40rem`), barre d'onglets en bas : **Crew, Fest, Moi** (spec §4.3).
- Icônes Phosphor « regular » via `@phosphor-icons/core` (`?raw`).
- Les commandes et l'état restent CQRS/ES (AGENTS.md) : le shell ne fait qu'observer l'état de connexion, il n'envoie aucune commande.
- Points d'arrêt **CHECKPOINT** : s'arrêter, lancer l'app, montrer, relecture, attendre validation.

## Décisions de ce plan (à valider en relisant)

1. **« Moi » avant Keycloak** : ouvre un panneau latéral « Moi » contenant la bascule de thème (Auto / Normal / Fort contraste), le lien « Administration » (`/admin.html`) et, **provisoirement**, le lien « Modifier le planning Crew » (`/update.html`) pour rendre l'édition découvrable. Ces deux liens disparaîtront ou seront filtrés par rôle dans le plan Keycloak. Pas de nom d'utilisateur tant qu'il n'y a pas d'identification.
2. **Bureau** : le même panneau « Moi » s'ouvre depuis un bouton icône `user-circle` en haut à droite.
3. **Hors ligne** : le bandeau orange fixe est remplacé par un badge `ds-status tone="warning"` dans la barre du haut : « Hors ligne — N action(s) en attente » ; rien quand connecté et file vide ; « Synchronisation — N action(s) » quand connecté avec une file non vide **depuis plus d'une seconde** (`SYNC_BADGE_DELAY_MS`) : chaque écriture en ligne passe par la file jusqu'à son accusé de réception, le badge n'apparaît donc pas pour un aller-retour normal.
4. **Page admin** : reçoit le shell sans indicateur de connexion (l'`AdminPanel` garde sa propre connexion ; le plan Keycloak le remplace).
5. **Changement d'identifiant d'édition** `edition-2024` → `edition-2026` : les événements et projections existants **ne sont pas touchés** (le log est en ajout seul, les projections ne filtrent pas par édition) ; le planning (`Schedule`) et le registre d'entrées (`EntryLog`) actuels **gardent `editionId: 'edition-2024'`** — et les nouveaux événements qui les modifient continuent de le porter — jusqu'à ce que Crew et Fest soient réinitialisés depuis `/admin.html` (événement `ModuleResetInitiated`). Après cette réinitialisation, les nouveaux agrégats sont créés avec `edition-2026` (les gestionnaires de commandes Crew et Fest ne passent l'édition qu'à la création). Cette réinitialisation est **une étape de déploiement** exigée par la spec §4.10 (« repartir de zéro ») ; elle est rappelée au CHECKPOINT de la Task 6.

## Review Focus

1. **URL inattendue** (`/index.html`, `/update.html`, `/fest.html?x=1`, `/fest.html#tab`, `/admin.html`, `/inconnu`) — l'onglet actif est juste, aucun onglet actif sur admin/inconnu ; Task 3 teste ces chemins.
2. **Connexion qui oscille** (hors ligne → en ligne avec file → en ligne vide) — le badge suit chaque état, jamais de texte périmé ; Task 4 teste la séquence.
3. **Clavier seul sur téléphone** — la barre du bas est atteignable au Tab, l'onglet actif est annoncé, « Moi » ouvre le panneau et le focus revient au bouton à la fermeture ; Task 4 teste ouverture/fermeture et focus.
4. **Contenu masqué par la barre du bas** — le bas de page reste accessible (marge réservée) ; Task 2 teste la présence de la réserve dans le CSS et le catalogue la montre.
5. **Préférence de thème changée dans « Moi »** puis rechargement — le choix persiste et s'applique avant le premier rendu de la page ; Task 1 teste `setThemePreference` + `initTheme`, Task 5 vérifie que chaque page appelle `initTheme()` dans le `<head>` ou au tout début du module.

---

### Task 1: Design system — icônes et API de thème

**Files:**
- Modify: `src/design-system/components/icons.ts`, `src/design-system/components/DsIcon.test.ts`
- Modify: `src/design-system/index.ts`; Create: `src/design-system/theme/themeApi.test.ts`
- Modify: `src/design-system/catalogue/catalogue.ts` (utiliser la nouvelle API au lieu d'appeler `applyTheme` + store à la main), `docs/design-system.md`

**Interfaces:**
- Produces: `IconName` étendu de `'users' | 'ticket' | 'user-circle' | 'wifi-slash'` (fichiers Phosphor `users`, `ticket`, `user-circle`, `wifi-slash`).
- Produces (dans `src/design-system/index.ts`) : `getThemePreference(store?: ThemeStore): ThemePreference`, `setThemePreference(pref: ThemePreference, store?: ThemeStore): void` (sauvegarde puis applique à `document.documentElement`), `THEME_LABELS: Readonly<Record<ThemePreference, string>>` = `{ auto: 'Auto', normal: 'Normal', contrast: 'Fort contraste' }`, ré-export de `THEME_PREFERENCES` et du type `ThemePreference`. Store par défaut : `new LocalStorageThemeStore()`.

- [ ] **Step 1: Tests** — `DsIcon.test.ts` : les 4 nouveaux noms rendent un SVG. `themeApi.test.ts` : avec un store en mémoire, `setThemePreference('contrast', store)` → `store.load() === 'contrast'` et `document.documentElement.dataset.theme === 'contrast'` ; `setThemePreference('auto', store)` → pas d'attribut `data-theme` ; `getThemePreference(store)` renvoie la valeur stockée ; `THEME_LABELS.contrast === 'Fort contraste'`.
- [ ] **Step 2:** `npm test -- src/design-system` — FAIL (noms inconnus, exports absents).
- [ ] **Step 3:** Implémenter ; le catalogue utilise `THEME_LABELS` et `setThemePreference` (un seul endroit pour les libellés) ; doc : section thème mise à jour.
- [ ] **Step 4:** `npm test -- src/design-system` — PASS ; suites complètes vertes.
- [ ] **Step 5:** `git commit -m "feat(design-system): navigation icons and theme API"`

### Task 2: Design system — barre d'app, onglets, barre du bas

**Files:**
- Create: `src/design-system/components/app-bar.css`, `src/design-system/components/nav.css`
- Modify: `src/design-system/index.css`, `src/design-system/catalogue/catalogue.ts`, `catalogue.test.ts`, `catalogue.css` si besoin, `docs/design-system.md`
- Modify: `src/design-system/tokens/tokens.ts` uniquement si un token manque (ex. hauteur de barre du bas) + `npm run tokens`

**Interfaces (classes CSS, BEM)** :
- `ds-app-bar` (en-tête, `role` implicite via `<header>`), `ds-app-bar__brand`, `ds-app-bar__nav`, `ds-app-bar__meta` (édition + statut), `ds-app-bar__actions`.
- `ds-nav` (sur `<nav aria-label="Modules">`), `ds-nav__list` (`<ul>`), `ds-nav__link` (`<a>`), état actif par `[aria-current="page"]` : fond `--color-accent-subtle`, texte `--color-accent-subtle-text`, plus un indicateur non coloré (soulignement épais `--space-1`) — jamais la couleur seule.
- `ds-bottom-nav` (sur `<nav aria-label="Navigation principale">`), `ds-bottom-nav__item` (`<a>` ou `<button type="button">`, icône au-dessus du libellé, `min-block-size: var(--target-large)`) ; visible seulement sous `40rem` (et `ds-app-bar__nav` caché sous `40rem`) ; fixée en bas, `z-index: var(--z-overlay)` ; réserve de place : `body:has(.ds-bottom-nav)` reçoit `padding-block-end` égal à la hauteur de la barre (via token).
- En fort contraste (les deux sélecteurs habituels) : liens actifs soulignés, bordure supérieure de la barre du bas `--border-width` `--color-border-strong`.

- [ ] **Step 1: Tests** — `catalogue.test.ts` : section « Navigation » présente ; chaque `.ds-nav__link` et `.ds-bottom-nav__item` a un nom accessible ; exactement un `[aria-current="page"]` par `nav` de démo ; axe sans violation ; nouveau test CSS (lecture de `nav.css`) : contient `aria-current`, `40rem`, `padding-block-end` et `var(--z-overlay)`. Les garde-fous existants (tokens only, `var()` existants, pas de px/z-index littéraux) doivent rester verts.
- [ ] **Step 2:** FAIL. **Step 3:** CSS + section catalogue (barre complète avec marque « Ludinator », onglets Crew/Fest, libellé « Édition 2026 », badge hors ligne, bouton « Moi » ; barre du bas Crew/Fest/Moi) + doc (quand utiliser, markup minimal, a11y). **Step 4:** PASS. **Step 5:** `git commit -m "feat(design-system): app bar, tabs and bottom navigation"`

### Task 3: Shell — domaine pur et constante d'édition

**Files:**
- Create: `src/shared/edition.ts`, `src/shared/edition.test.ts`
- Create: `src/shell/domain/navigation.ts`, `navigation.test.ts`, `src/shell/domain/connectionLabel.ts`, `connectionLabel.test.ts`
- Create: `src/shell/ports/ConnectionStatusSource.ts`

**Interfaces:**
- `CURRENT_EDITION: Readonly<{ id: EditionId; label: string }>` = `{ id: 'edition-2026', label: 'Édition 2026' }`.
- `type ModuleId = 'crew' | 'fest'` ; `NAV_ITEMS: ReadonlyArray<{ id: ModuleId; label: string; href: string; icon: 'users' | 'ticket' }>` = `[{ id: 'crew', label: 'Crew', href: '/', icon: 'users' }, { id: 'fest', label: 'Fest', href: '/fest.html', icon: 'ticket' }]`.
- `activeModule(pathname: string): ModuleId | null`.
- `interface ConnectionInfo { connected: boolean; queueLength: number }` ; `connectionLabel(info: ConnectionInfo): string | null`.
- `interface ConnectionStatusSource { onConnectionChange(cb: (info: ConnectionInfo) => void): void }` (compatible avec `WsClient.onConnectionChange` — vérifier la signature, sans modifier `WsClient`).

- [ ] **Step 1: Tests**

```ts
expect(CURRENT_EDITION).toEqual({ id: 'edition-2026', label: 'Édition 2026' })
expect(activeModule('/')).toBe('crew')
expect(activeModule('/index.html')).toBe('crew')
expect(activeModule('/update.html')).toBe('crew')
expect(activeModule('/fest.html')).toBe('fest')
expect(activeModule('/admin.html')).toBeNull()
expect(activeModule('/inconnu')).toBeNull()
expect(connectionLabel({ connected: true, queueLength: 0 })).toBeNull()
expect(connectionLabel({ connected: false, queueLength: 0 })).toBe('Hors ligne')
expect(connectionLabel({ connected: false, queueLength: 3 })).toBe('Hors ligne — 3 actions en attente')
expect(connectionLabel({ connected: false, queueLength: 1 })).toBe('Hors ligne — 1 action en attente')
expect(connectionLabel({ connected: true, queueLength: 2 })).toBe('Synchronisation — 2 actions')
```
(`activeModule` reçoit `location.pathname`, donc sans query ni hash ; tester aussi `'/fest.html/'` → `null`.)

- [ ] **Step 2:** `npm test -- src/shell src/shared` — FAIL. **Step 3:** Implémenter (aucun import DOM). **Step 4:** PASS. **Step 5:** `git commit -m "feat(shell): navigation model, connection label and edition constant"`

### Task 4: Shell — composant `<app-shell>`

**Files:**
- Create: `src/shell/adapters/ui/AppShell.ts`, `AppShell.test.ts`, `src/shell/shell.ts` (point d'entrée : importe `../design-system/index`, appelle `initTheme()`, importe `AppShell`)

**Interfaces:**
- Consumes: Tasks 1–3 ; briques `ds-icon`, `ds-status`, `ds-drawer` (`open(opener)`, `close()`, `body`), `ds-segmented` (`value`, événement `change` `{ value }`).
- Produces: `<app-shell>` ; propriété `connection: ConnectionStatusSource | null` (l'affecter abonne le badge ; une seule souscription même si réaffectée — la dernière source gagne) ; attribut optionnel `pathname` pour les tests (défaut `location.pathname`) ; `customElements` guard + `HTMLElementTagNameMap`.
- Rendu (light DOM, construit une fois) : `<header class="ds-app-bar">` avec marque « Ludinator » (lien `/`), `<nav class="ds-nav" aria-label="Modules">` depuis `NAV_ITEMS` avec `aria-current="page"` sur `activeModule(pathname)`, `CURRENT_EDITION.label`, zone de statut (`ds-status tone="warning"` avec icône `wifi-slash`, cachée par `hidden` quand `connectionLabel` est `null`), bouton « Moi » (`ds-button ds-button--ghost ds-button--icon`, `<ds-icon name="user-circle" label="Moi">`) ; `<nav class="ds-bottom-nav" aria-label="Navigation principale">` avec Crew, Fest (liens) et Moi (bouton) ; `<ds-drawer heading="Moi">` contenant `<ds-segmented label="Thème">` (options `THEME_PREFERENCES` / `THEME_LABELS`, valeur initiale `getThemePreference()`, `change` → `setThemePreference`) et une `ds-list` de liens « Administration » (`/admin.html`) et « Modifier le planning Crew » (`/update.html`).

- [ ] **Step 1: Tests** (`AppShell.test.ts`, store de thème injectable via une propriété `themeStore` pour isoler `localStorage`) :
  - `pathname="/fest.html"` → le lien Fest des deux `nav` a `aria-current="page"`, Crew non ; `pathname="/admin.html"` → aucun `aria-current`.
  - Le texte « Édition 2026 » est présent une seule fois.
  - Source factice : émettre `{connected:false,queueLength:2}` → badge visible avec « Hors ligne — 2 actions en attente » ; puis `{connected:true,queueLength:0}` → badge `hidden`.
  - Clic sur « Moi » (haut) → `ds-drawer` ouvert (stub `showModal` comme dans `DsDrawer.test.ts`) ; fermeture → focus revenu sur le bouton cliqué ; idem depuis le bouton « Moi » du bas.
  - Changement du `ds-segmented` à `contrast` → `themeStore.load() === 'contrast'` et `data-theme="contrast"`.
  - Liens « Administration » → `/admin.html`, « Modifier le planning Crew » → `/update.html`.
  - Aucun attribut `style` dans le rendu ; axe sans violation (règle `color-contrast` désactivée comme dans le catalogue).
- [ ] **Step 2:** `npm test -- src/shell` — FAIL. **Step 3:** Implémenter. **Step 4:** PASS. **Step 5:** `git commit -m "feat(shell): app-shell component with tabs, bottom nav and Moi panel"`

### Task 5: Intégration dans les pages

**Files:**
- Modify: `index.html`, `update.html`, `fest.html`, `admin.html` : retirer la `<nav class="navbar…">`, la `<div id="offline-banner">` et la règle CSS `.navbar .dropdown-menu` ; ajouter `<app-shell></app-shell>` en premier enfant de `<body>` et `<script type="module" src="/src/shell/shell.ts"></script>` dans le `<head>` (avant le CSS Bootstrap n'est pas requis ; le module applique le thème au plus tôt). Garder le lien CSS Bootstrap (contenu non migré).
- Modify: `src/crew/crew.ts` : `EDITION_ID` → `CURRENT_EDITION.id` ; supprimer la gestion de `offline-banner` ; `document.querySelector('app-shell')!.connection = ws` (avec garde si absent).
- Modify: `src/fest/fest.ts` : même traitement du bandeau → `connection`.
- Create: `src/shell/pages.test.ts`

- [ ] **Step 1: Tests** (`pages.test.ts`, lecture des fichiers HTML et TS en texte) : chaque page (`index.html`, `update.html`, `fest.html`, `admin.html`) contient exactement un `<app-shell` et `/src/shell/shell.ts`, ne contient plus `navbar`, `offline-banner` ni `dropdown` ; `src/crew/crew.ts` et `src/fest/fest.ts` ne contiennent plus `offline-banner` ; `git grep "edition-2024"` équivalent : aucun fichier sous `src/` (hors tests) ne contient `edition-2024` ; `src/crew/crew.ts` importe `CURRENT_EDITION`.
- [ ] **Step 2:** `npm test -- src/shell/pages` — FAIL. **Step 3:** Modifier les pages et modules. **Step 4:** PASS ; suites complètes, `bun test` racine, build verts ; `curl` 200 sur `/`, `/update.html`, `/fest.html`, `/admin.html` (serveur de dev).
- [ ] **Step 5:** `git commit -m "feat(shell): use app-shell on all pages, single edition constant"`

### Task 6: CHECKPOINT — démo et relecture de branche

- [ ] `make dev` ; montrer `/`, `/update.html`, `/fest.html`, `/admin.html` en largeur bureau et téléphone, dans les deux thèmes, au clavier : onglet actif, édition, panneau « Moi » (bascule de thème persistante après rechargement), badge hors ligne (couper le serveur Bun).
- [ ] Relecture finale de branche multi-angles (spec/archi, accessibilité, composants, design system, intégration pages).
- [ ] Rappeler l'étape de déploiement (décision 5) : tant que Crew et Fest n'ont pas été réinitialisés depuis `/admin.html`, les données stockées gardent `edition-2024` alors que l'en-tête affiche « Édition 2026 ».
- [ ] Attendre la validation avant le plan suivant (Keycloak et rôles).
