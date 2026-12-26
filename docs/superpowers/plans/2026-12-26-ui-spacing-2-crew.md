# Espacement et sections, étape 2 : Crew — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dans Crew, on distingue d'un coup d'œil un poste de ses créneaux, on trie les listes, et créer ou coller une liste se fait dans un panneau, plus au milieu des données.

**Architecture:** `CrewPlanningScreen` porte une seule section (`h2`, action, barre d'outils, vue affichée) dont l'en-tête et la barre sont **permanents** : seul le contenu de la vue est reconstruit à chaque état reçu, donc le focus et la saisie tiennent. Le tri est fait de fonctions pures dans `application/planning`, mémorisé par appareil derrière un port. Affichage seulement : aucune commande, aucun événement, aucune projection ne change.

**Tech Stack:** Web Components TypeScript, briques `ds-sections` / `ds-section` / `ds-toolbar` de l'étape 1, Vitest + jsdom, playwright-core hors dépôt.

**Spec:** `docs/superpowers/specs/2026-12-26-ui-spacing-revision-design.md`, « Étape 2 — Crew », objectifs 3 à 6 et tableau « Principes d'interface » (lignes d'étape 2).

## Global Constraints

- TDD strict : test rouge, code minimal, test vert, commit. Textes de l'app en français, tutoiement, forme inclusive (« ajouté·e »).
- Design system seul : pas d'attribut `style`, pas de couleur, d'écart ou de `z-index` en dur, aucune marge dans un écran. Écarts en rem, par les briques : 2rem entre sections, 1.5rem entre sous-sections (`ds-sections--nested`), 1rem entre briques (`ds-stack`), 0.5rem entre titre, barre d'outils et liste (`ds-section`).
- Hexagonal : tri et comptes dans `src/crew/application/planning/` (fonctions pures), stockage derrière un port, aucun accès à `localStorage` depuis un composant.
- Les listes sont reconstruites à chaque état reçu et rendent le focus par `data-key` : garder les clés `post:<id>`, `assign:<slotId>`, `add-post`, `volunteer:<id>`, `add-volunteer`, `deroule:<slotId>`, `deroule:first-day`, `deroule:view`.
- `ds-drawer` : ne jamais remplacer le contenu de l'hôte pendant qu'il est ouvert, passer par `drawer.body`.
- Ne jamais ajouter de classe à `this` dans un constructeur : le faire dans `connectedCallback` ou `build()`.
- Chevron (`ds-list__item--open`) seulement sur une ligne qui ouvre quelque chose. Boutons d'en-tête : secondaires.
- `npm test`, jamais `npx vitest`. Ne jamais toucher `VIBE.md`, `ludinator.db`, `.env.keycloak`, `secrets/*`. Pas de fusion ni de push sans demande explicite.

## Choix faits dans ce plan (à valider)

1. **Démo intermédiaire après la Task 1** : les postes en sections, avant le reste.
2. **« Modifier » remplace le chevron du poste.** Le nom est un titre `h3`, non cliquable.
3. **Compteurs** : « Postes (5) », ou « Postes (3 sur 5) » dès qu'un filtre ou la recherche en cache.
4. **Un poste sans créneau** affiche « min 2 » sans dire « complet » : il n'a rien à remplir, mais il n'est pas prêt.
5. **Sur téléphone, recherche et « Trier par » passent l'un sous l'autre** ; ils sont côte à côte dès que la place le permet.
6. **Vue Déroulé** : elle garde les puces et la recherche, sans tri (elle est rangée par heure).
7. **« Voir la fiche »** après un ajout ouvre la fiche dans le même panneau.
8. **Nouveau poste** : les parties « Créneaux » et « Copier » n'apparaissent qu'une fois le poste créé, au lieu d'être grisées.

## Review Focus

1. **Un état arrive pendant qu'on tape** (recherche, nom à ajouter, liste collée) ou pendant que « Trier par » a le focus : rien n'est perdu (Task 1, 2, 4).
2. **Deux postes ou deux bénévoles du même nom** : chaque « Modifier » ouvre le bon poste, « Voir la fiche » ouvre la personne ajoutée et non l'homonyme (Task 1, 4).
3. **Tri mémorisé illisible ou d'une ancienne version, stockage refusé** : l'écran s'ouvre trié par nom (Task 2).
4. **Tout est complet et « À compléter » est actif** (réglage de départ d'un·e admin) : l'écran le dit et propose « Effacer les filtres », il n'a pas l'air vide (Task 3).
5. **Ajout hors ligne** : la commande attend dans la file, le nom n'est pas perdu, et aucun « ajouté·e » n'est annoncé avant l'accord du serveur (Task 4).

---

### Task 1: Postes en sections

**Files:**
- Modify: `src/crew/application/planning/postsView.ts`, `src/crew/adapters/ui/planning/PostsViewList.ts`, `PlanningFiltersBar.ts`, `CrewPlanningScreen.ts`, `VolunteersViewList.ts` (rien d'autre que ce que la section impose)
- Test: `src/crew/application/planning/planning.test.ts`, `CrewPlanningScreen.test.ts`

**Interfaces — Produces:**
- `PostRows` gagne `todo: number` (créneaux sous leur minimum parmi les jours filtrés, sans tenir compte de « À compléter » ni de la recherche), `missing: number` (Σ max(0, min − affecté·es) sur ces mêmes créneaux), `hasSlots: boolean` (le poste a au moins un créneau, tous jours confondus).
- `postSummary(row: PostRows): string` dans `postsView.ts`.
- Dans `CrewPlanningScreen`, une `section.ds-section` permanente : `div.ds-section__header` (`h2` + `div.ds-section__actions`), la barre, puis `vuePane`. `byKey` cherche aussi dans l'en-tête.

- [ ] **Step 1: Write the failing tests**

`planning.test.ts` :
```ts
it('postsView counts what is left to fill per post, whatever « À compléter » and the search hide', () => {
  const row = (filters: Partial<PlanningFilters>, id: string) =>
    postsView(fixtureA, { days: new Set(), todoOnly: false, search: '', ...filters }).find(r => r.post.id === id)!
  expect(row({}, 'bar')).toMatchObject({ todo: 3, missing: 8, hasSlots: true })
  expect(row({ days: new Set(['samedi']) }, 'bar')).toMatchObject({ todo: 2, missing: 5 })
  expect(row({ search: 'léa' }, 'bar')).toMatchObject({ todo: 3, missing: 8 })
  expect(postSummary(row({}, 'bar'))).toBe('min 3 · 3 à compléter')
  expect(postSummary(row({}, 'accueil'))).toBe('min 1 · complet')
  expect(postSummary(row({}, 'parking'))).toBe('min 2')
})
```
`CrewPlanningScreen.test.ts` :
```ts
it('shows each post as a section: its name as a title, then only its slots in the list', () => {
  const { screen } = mount()
  const posts = [...screen.querySelectorAll('posts-view-list > section.ds-section')]
  expect(posts.map(s => s.querySelector('h3')!.textContent)).toEqual(['Bar', 'Montage', 'Parking'])
  const bar = posts[0]!
  expect(document.getElementById(bar.getAttribute('aria-labelledby')!)!.textContent).toBe('Bar')
  expect(bar.querySelector('h3 button, h3 a')).toBeNull()
  expect(bar.querySelector('.ds-section__header .ds-section__meta')!.textContent).toBe('min 3 · 3 à compléter')
  const edit = bar.querySelector<HTMLButtonElement>('.ds-section__actions button')!
  expect([edit.textContent, edit.getAttribute('aria-label'), edit.dataset.key]).toEqual(['Modifier', 'Modifier Bar', 'post:bar'])
  expect(bar.querySelectorAll('.ds-list > li')).toHaveLength(3)
  expect(bar.querySelector('.ds-list')!.textContent).not.toContain('Bar')
  expect(posts[2]!.querySelector('.ds-list')!.textContent).toBe('Aucun créneau')
})
it('puts the title and « + Nouveau poste » above the toolbar, the toolbar right above the posts', () => {
  const { screen } = mount()
  const section = screen.querySelector('planning-filters-bar')!.parentElement!
  expect(section.matches('section.ds-section')).toBe(true)
  expect(section.querySelector(':scope > .ds-section__header > h2')!.textContent).toMatch(/^Postes/)
  const add = section.querySelector<HTMLButtonElement>(':scope > .ds-section__header button[data-key="add-post"]')!
  expect([add.textContent, add.className]).toEqual(['+ Nouveau poste', 'ds-button ds-button--secondary'])
  expect(section.querySelector('planning-filters-bar')!.classList.contains('ds-toolbar')).toBe(true)
  expect(section.querySelector('planning-filters-bar')!.nextElementSibling!.querySelector('posts-view-list')).not.toBeNull()
  expect(screen.querySelector('posts-view-list')!.className).toBe('ds-sections ds-sections--nested')
})
it('two posts with the same name: each « Modifier » opens its own post', …)      // deux « Bar », ids bar et bar2 : detail.postId de open-post
it('read-only: no « Modifier », no « + Nouveau poste », the titles stay', …)
it('keeps the search text and its focus when a new state arrives', …)           // même nœud input avant et après
```
Les tests existants qui cherchent le poste dans la liste s'adaptent au titre et à « Modifier » ; ceux du focus (`:396`, `:413`, `:428`, `:500`, `:510`) gardent leurs clés et leur intention. « marks the rows that open something » perd la ligne de poste.

- [ ] **Step 2: Run** `npm test -- src/crew` → FAIL sur les nouveaux tests.
- [ ] **Step 3: Implement.** L'en-tête et la barre sont construits une fois. En vue Bénévoles et Déroulé, le `h2` dit « Bénévoles » / « Déroulé » et le bouton est caché (`hidden`) ; leurs actions arrivent en Task 4. Id du `h3` : à partir de l'id du poste, pas de son nom. La hiérarchie est `h1` Crew (masqué), `h2` vue, `h3` poste.
- [ ] **Step 4: Run** `npm test -- src/crew src/design-system` → PASS, `npm run type-check`.
- [ ] **Step 5: Mesurer dans le navigateur** (`/tmp/ludi-e2e/ui-spacing`, à 390 et 1280 px, deux thèmes) : 1.5rem entre deux postes, 0.5rem entre un titre et ses créneaux, « Modifier » sur la ligne du titre, pas de défilement horizontal, y compris avec un nom de poste de 60 caractères.
- [ ] **Step 6: Commit** `feat(crew): each post is a section above its slots`. **Montrer cette étape à l'utilisatrice**, sans arrêter la suite.

### Task 2: Tri mémorisé

**Files:**
- Create: `src/crew/application/planning/sorting.ts`, `src/crew/ports/PlanningSortStore.ts`, `src/crew/adapters/storage/LocalStoragePlanningSortStore.ts` (et leurs tests)
- Modify: `postsView.ts`, `volunteersView.ts`, `PlanningFiltersBar.ts`, `PostsViewList.ts`, `VolunteersViewList.ts`, `CrewPlanningScreen.ts`, `src/crew/wireCrew.ts`

**Interfaces — Produces:**
```ts
// sorting.ts
export type PostSort = 'name' | 'todo'
export type VolunteerSort = 'name' | 'hours-asc' | 'hours-desc' | 'conflicts'
export interface PlanningSort { posts: PostSort; volunteers: VolunteerSort }
export const DEFAULT_SORT: PlanningSort            // name, name
export function parsePlanningSort(raw: unknown): PlanningSort   // champ inconnu ou invalide → 'name'
// PlanningSortStore.ts
export interface PlanningSortStore { load(): PlanningSort; save(sort: PlanningSort): void }
// lectures
postsView(view, filters, sort: PostSort = 'name'); volunteersView(view, filters, sort: VolunteerSort = 'name')
// PlanningFiltersBar : événement SORT_CHANGE = 'sort-change', detail { value: string } ; setState reçoit aussi la vue et le tri
// CrewPlanningScreen : set sortStore(store: PlanningSortStore)
```
Clé de stockage : `ludinator:crew:sort` (JSON). Modèle : `LocalStorageFestViewStore`.

- [ ] **Step 1: Write the failing tests**
```ts
const names = (sort: VolunteerSort) => volunteersView(fixtureA, NO_FILTERS, sort).map(v => v.name)
expect(names('hours-asc')).toEqual(['Paul', 'Léa', 'Tom', 'Inès', 'Max', 'Karim'])
expect(names('hours-desc')).toEqual(['Karim', 'Inès', 'Max', 'Léa', 'Tom', 'Paul'])
expect(postsView(fixtureA, NO_FILTERS, 'todo').map(r => r.post.name)).toEqual(['Bar', 'Montage', 'Accueil', 'Cuisine', 'Parking'])
```
  - `'conflicts'` : les personnes en conflit d'abord, puis par nom, dans chaque groupe. `'todo'` : à égalité de `todo`, plus grand `missing` d'abord, puis nom ; un poste sans créneau en fin.
  - `parsePlanningSort` : `null`, `'x'`, `{ posts: 'zzz' }`, `{ volunteers: 'hours-asc' }` → jamais d'exception, valeurs valides gardées.
  - Adaptateur : relit ce qu'il a écrit ; JSON cassé, `getItem` ou `setItem` qui lève → `DEFAULT_SORT`, sans exception.
  - Écran : `it('sorts the shown view, remembers it, and keeps the focus on the menu')` — options « Nom (A → Z) », « À compléter d'abord » pour Postes ; « Nom (A → Z) », « Heures : moins chargé·es d'abord », « Heures : plus chargé·es d'abord », « Conflits d'abord » pour Bénévoles ; `save` reçoit les deux tris ; après `change` puis un nouvel état, `document.activeElement` est toujours le même `select`. En lecture seule le menu est là ; en Déroulé il est absent.
- [ ] **Step 2: Run** `npm test -- src/crew` → FAIL.
- [ ] **Step 3: Implement.** Champ « Trier par » après la recherche, dans la barre. `wireCrew` crée l'adaptateur et le donne à l'écran.
- [ ] **Step 4: Run** `npm test -- src/crew` → PASS.
- [ ] **Step 5: Commit** `feat(crew): sort posts and volunteers, remembered per device`.

### Task 3: Compteurs, annonces, états vides, chargement

**Files:** Modify `CrewPlanningScreen.ts`, `PostsViewList.ts`, `VolunteersViewList.ts`, `DerouleView.ts`, `src/crew/wireCrew.ts` ; tests voisins.

**Interfaces — Produces:** événement `clear-filters` (sans détail), émis par les listes ; `CrewPlanningScreen` gagne `set online(online: boolean)` (défaut `true`), alimenté par `onConnectionChange` seulement (pas par `ws.connected`, faux pendant la connexion initiale).

- [ ] **Step 1: Write the failing tests**
  - Titre : `Postes (3 sur 5)` pour un·e admin au départ (fixtureA), `Postes (5)` sans filtre ; `Bénévoles (6)`, puis `Bénévoles (1 sur 6)` après la recherche « léa ».
  - Annonce : une région `role="status"` permanente dit « 1 bénévole sur 6 », « 3 postes sur 5 », « 4 créneaux » ou « Aucun résultat » après un changement de recherche ou de filtre ; elle ne change **pas** quand seul un nouvel état arrive.
  - Aucun résultat : `it('offers to clear what hides everything')` — Bénévoles : « Aucun bénévole ne correspond à la recherche. » et « Effacer la recherche » ; Postes et Déroulé : « Aucun créneau ne correspond aux filtres. » et « Effacer les filtres » (jours, « À compléter » et recherche). Après le clic, la liste revient et le focus est dans le champ Rechercher. Liste vraiment vide : texte actuel, sans ce bouton.
  - Chargement : avant le premier état, une région `role="status"` dit « Chargement… » et la section du planning est cachée ; après `online = false`, « Hors ligne. Les données s'afficheront au retour de la connexion. » ; au premier état, la région est vide et la section visible.
- [ ] **Step 2: Run** `npm test -- src/crew` → FAIL.
- [ ] **Step 3: Implement.** Les deux régions existent dès `build()`, seul leur texte change.
- [ ] **Step 4: Run** `npm test -- src/crew` → PASS.
- [ ] **Step 5: Commit** `feat(crew): counts, search announcement, empty and loading states`.

### Task 4: Panneau « Ajouter des bénévoles »

**Files:**
- Create: `src/crew/adapters/ui/planning/AddVolunteersDrawer.ts` (et son test)
- Modify: `VolunteersViewList.ts` (perd `addZone`, `toggle`, `panel`), `BulkAddVolunteers.ts:88`, `CrewPlanningScreen.ts`, `src/shared/ui/dom.ts`, `src/admin/ui/AdminEdition.ts` ; tests voisins

**Interfaces — Produces:**
- `fieldRow(control: FieldControl, button: HTMLButtonElement): HTMLElement` dans `dom.ts` (le `div.ds-field__row`), et `field(label, control, hint?, button?)` qui l'utilise ; `AdminEdition` reprend `fieldRow`.
- `<add-volunteers-drawer>` : `send`, `toast`, `set view(view: CrewView)`, événement `view-volunteer` `{ volunteerId }`. Titre du panneau : « Ajouter des bénévoles ».

- [ ] **Step 1: Write the failing tests**
  - Structure : hôte `ds-sections`, deux `section.ds-section` nommées par leur `h3` « Un·e bénévole » et « Coller une liste » ; la première a le champ « Nom » et « Ajouter » sur la même ligne (`.ds-field__row`), l'erreur dessous.
  - Reprendre de `VolunteersViewList.test.ts` les cas « chain add » et « Coller une liste » qui restent vrais (Entrée puis bouton, 100 caractères, refus remis dans le champ, saisie gardée quand un état arrive).
  - `it('says what is missing instead of doing nothing')` : nom vide → « Indique un nom. », `aria-invalid`, focus dans le champ, rien d'envoyé.
  - `it('offers the sheet of the person just added, not of a namesake')` : une « Léa » (`lea`) existe ; après l'accord du serveur, toast « Léa ajouté·e » avec « Voir la fiche » ; l'état suivant contient `lea` et `lea2` ; l'action émet `view-volunteer` avec `lea2`. Si l'état n'est pas encore arrivé au moment du clic, la fiche s'ouvre à son arrivée.
  - `it('announces nothing before the server agrees')` : tant que `send` est en attente, aucun toast.
  - Liste collée : toast « 12 bénévoles ajouté·es », « 1 bénévole ajouté·e », « 3 sur 12 ajouté·es ».
  - Écran : « + Ajouter des bénévoles » (`data-key="add-volunteer"`, secondaire) dans l'en-tête en vue Bénévoles, absent en lecture seule et dans les autres vues ; il ouvre le panneau ; `view-volunteer` montre la fiche dans le même panneau ; à la fermeture le focus revient au bouton, ou à la ligne de la personne si sa fiche était ouverte.
- [ ] **Step 2: Run** `npm test -- src/crew src/admin src/shared` → FAIL.
- [ ] **Step 3: Implement.** L'élément est créé une fois et gardé : le texte tapé survit à une fermeture. Pour trouver la personne ajoutée : ids connus au moment de l'envoi, comme `PostDrawer.checkAdoption`.
- [ ] **Step 4: Run** la même commande → PASS.
- [ ] **Step 5: Commit** `feat(crew): add volunteers in a side panel`.

### Task 5: Panneaux en sections

**Files:** Modify `PostDrawer.ts`, `VolunteerDrawer.ts`, `AssignDrawer.ts` ; tests voisins.

| Panneau | Contenu, dans des `ds-sections` |
|---|---|
| Poste | pile Nom, Minimum, Lieu ; section « Créneaux » (liste, avis, « + Ajouter un créneau ») ; section « Copier des créneaux » (select et « Copier » sur la même ligne) ; « Supprimer le poste » |
| Bénévole | pile Nom ; sections « Compte », « Présence », « Créneaux » (liste et total) ; « Supprimer le bénévole » |
| Affecter | pile résumé et personnes déjà là ; section « Disponibles (N) » avec la recherche au-dessus de sa liste ; « Indisponibles (N) » |

- [ ] **Step 1: Write the failing tests** : pour chaque panneau, `it('is a column of named sections')` (hôte du contenu en `ds-sections`, chaque `section.ds-section` nommée par son `h3`, dans l'ordre du tableau). `PostDrawer` : `it('shows the slots and the copy only once the post exists')` — cachés pour un nouveau poste, visibles dès que l'état contient le poste créé, sans déplacer le focus. Les tests existants sur des contrôles désactivés avant création s'adaptent.
- [ ] **Step 2: Run** `npm test -- src/crew` → FAIL.
- [ ] **Step 3: Implement.** Structure seulement : textes, clés de focus et ordre au clavier inchangés. Les titres focalisables (`slotsHeading`, `availableTitle`) le restent.
- [ ] **Step 4: Run** `npm test -- src/crew` → PASS.
- [ ] **Step 5: Commit** `feat(crew): drawers in named sections`.

### Task 6: Déroulé, Mes créneaux, Statistiques

**Files:** Modify `DerouleView.ts`, `mySlots/MySlotsScreen.ts`, `mySlots/OpenSlotsDrawer.ts`, `CrewStatsView.ts` ; tests voisins.

- [ ] **Step 1: Write the failing tests** `it('is a column of named sections')` :
  - Déroulé : `ds-sections ds-sections--nested`, une section par jour ; le jour passe de `h2` à `h3` (sous le `h2` « Déroulé » de l'écran) ; `deroule:first-day` reste sur le premier titre.
  - Mes créneaux : `content` en `ds-sections` ; première section « Bonjour … » (`h2`, édition, messages, prochain créneau) ; une section par jour (`h3`) ; dernière pile « Créneaux à pourvoir » et « Ma présence ». La classe `my-slots__day` disparaît.
  - Créneaux à pourvoir : `ds-sections--nested`, une section par jour.
  - Statistiques : deux sections, « Heures par bénévole » et « Remplissage des postes ».
- [ ] **Step 2: Run** `npm test -- src/crew` → FAIL.
- [ ] **Step 3: Implement.** Structure seulement. Le retour du focus sur le `h2` de Mes créneaux et sur le titre d'un message est conservé.
- [ ] **Step 4: Run** `npm test`, `npm run test:server`, `npm run build` → tout PASS.
- [ ] **Step 5: Commit** `feat(crew): running order, my slots and statistics in sections`.

### Task 7: Vérification dans un vrai navigateur, puis démo

**Files:** aucun, sauf correction (test d'abord, puis commit `fix(…)`). Scripts dans `/tmp/ludi-e2e/ui-spacing`, jamais commités.

- [ ] **Step 1: Étendre les mesures** : écarts des Global Constraints sur chaque vue et panneau de Crew ; à 360, 390 et 1280 px, deux thèmes, texte à 200 % ; noms longs (poste de 60 caractères, bénévole de 100), 60 bénévoles, base vide. Aucun défilement horizontal, aucun bouton sur du texte, survol qui remplit la ligne.
- [ ] **Step 2: Dérouler les tâches principales**, au doigt puis au clavier seul : trouver un créneau à compléter et y affecter quelqu'un, dont « Affecter quand même ? » ; trier et recharger la page ; ajouter une personne puis « Voir la fiche » ; coller 12 noms ; créer un poste et son premier créneau. Puis chaque échec : nom vide, nom refusé, hors ligne au démarrage et pendant un ajout, recherche sans résultat.
- [ ] **Step 3: Vérifier le rôle staff** : tri et recherche présents, aucune action de gestion.
- [ ] **Step 4: Captures** à regarder une par une, puis relecture finale de la branche.
- [ ] **Step 5: Démo** : donner les adresses et **attendre la validation** avant toute fusion et avant le plan de l'étape 3.
