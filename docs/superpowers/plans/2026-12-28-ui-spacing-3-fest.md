# Espacement et sections, étape 3 : Fest — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dans Fest, un·e admin modifie une activité en touchant son créneau dans le programme, retrouve une activité sans créneau, et les titres de créneaux se lisent sur téléphone.

**Architecture:** `FestScreen` porte la section « Programme » (en-tête et barre d'outils permanents), `ProgrammeView` ne reconstruit que les jours et leurs listes. Les activités sans créneau viennent d'une fonction pure de `application/programme`. Affichage seulement : aucune commande, aucun événement, aucune projection ne change.

**Tech Stack:** Web Components TypeScript, briques `ds-sections` / `ds-section` / `ds-toolbar` / `ds-list` du design system, Vitest + jsdom, playwright-core hors dépôt.

**Spec:** `docs/superpowers/specs/2026-12-26-ui-spacing-revision-design.md`, « Étape 3 — Fest », objectifs 1, 2, 6, 7 et tableau « Principes d'interface ». Beads : `ludinator-ei1`, `ludinator-kea`.

## Global Constraints

- TDD strict : test rouge, code minimal, test vert, commit. Textes de l'app en français, tutoiement, forme inclusive.
- Design system seul : pas d'attribut `style`, de couleur, d'écart ou de `z-index` en dur, aucune marge dans un écran. 2rem entre sections (`ds-sections`), 1.5rem entre sous-sections (`ds-sections--nested`), 1rem entre briques (`ds-stack`), 0.5rem entre un titre et son contenu (`ds-section`).
- Hexagonal : Fest n'importe rien de `src/crew/`. Ce qui sert aux deux va dans `src/shared/`.
- Les listes sont reconstruites à chaque état reçu et rendent le focus par `data-key`. Garder `new-activity`, `register:<slotId>`, `people:<slotId>`, `correct:<regId>`, `cancel:<regId>`, `slot-add`, `slot-edit:<slotId>`, `slot-del:<slotId>`, `edit:<entryId>`, `delete:<entryId>`.
- `ds-drawer` : passer par `drawer.body`. Ne jamais ajouter de classe à `this` dans un constructeur.
- Chevron (`ds-list__item--open`) seulement sur une ligne qui ouvre quelque chose. Boutons d'en-tête : secondaires.
- Pas de tri sur le programme. Le staff ne voit ni « + Nouvelle activité », ni ligne cliquable, ni « Sans créneau ».
- `npm test`, jamais `npx vitest`. Ne jamais toucher `VIBE.md`, `ludinator.db`, `.env.keycloak`, `secrets/*`. Pas de fusion ni de push sans demande explicite.

## Choix faits dans ce plan (à valider)

1. **« 1 / 3 » et « il manque 1 » passent sous le titre du créneau**, dans la même zone. Il ne reste que « Inscrire » à droite.
2. **Nom lu par un lecteur d'écran** : « Modifier Tournoi, » puis tout ce que la ligne montre (heures, lieu, remplissage). La spec disait « Modifier Tournoi » seul, ce qui aurait caché les heures et donné le même nom à deux créneaux.
3. **1rem entre la barre d'outils et le premier jour**, comme pour « Postes » : la barre est suivie d'un titre.
4. **Pas de nombre dans le titre « Programme »** ; la recherche continue d'annoncer « 2 créneaux », et pour un·e admin « 2 créneaux, 1 activité sans créneau ».
5. **Avant les premières données, le compteur d'entrées reste utilisable** (il marche hors ligne) : seuls les totaux et « Aucune saisie » sont cachés, car ils seraient faux.
6. **Panneau d'activité, créneaux** : « Sam 09:00–12:00 », « max 13 » dessous, les boutons ensemble.
7. **Hors de ce plan** : la saisie dans le panneau d'activité garde les faiblesses corrigées dans celui d'un poste (panneau fermé avant la réponse du serveur, deux activités du même nom créées en même temps). C'est un changement de comportement, suivi dans la bead `ludinator-1zi`.

## Review Focus

1. **L'activité perd son dernier créneau pendant que son panneau est ouvert** : à la fermeture, le focus va sur sa ligne « Sans créneau », pas en haut de la page (Task 2).
2. **Une recherche ne trouve qu'une activité sans créneau** : l'admin la voit, sans « Aucun créneau ne correspond » ; le staff voit ce message (Task 2).
3. **Un état arrive pendant qu'on tape** dans la recherche ou dans « Nom » sous un créneau : ni texte ni focus perdus (Task 1).
4. **Un message arrive pendant qu'un « Annuler » est affiché** (liste d'attente, refus, saisie disparue) : il attend, la suppression n'est pas envoyée (Task 3, Task 4).
5. **Téléphone hors ligne au démarrage à l'entrée** : on peut valider une entrée, elle apparaît « à envoyer », aucun total faux n'est montré (Task 4, Task 5).

## Ordre

Branche `ui-spacing-fest`, dans un worktree créé depuis `main` (`node_modules` copié par `cp -al`, jamais par lien symbolique). Task 1 → Task 2 → Task 5. Task 3 et Task 4 touchent d'autres fichiers et se font en parallèle de 1 et 2 ; Task 5 attend aussi Task 4. Task 6 à la fin.

---

### Task 1: Le programme en sections, la ligne qui ouvre l'activité

**Files:**
- Modify: `src/design-system/components/list.css`, `src/design-system/components/reflow.test.ts`, le catalogue (section des listes), `docs/design-system.md`
- Modify: `src/fest/adapters/ui/programme/ProgrammeView.ts`, `ProgrammeFiltersBar.ts`, `RegisterInline.ts`, `src/fest/adapters/ui/FestScreen.ts` ; tests voisins

**Interfaces — Produces:**
- Classe `ds-list__statuses` : rangée de `ds-status` dans un `ds-list__item`, qui passe à la ligne, écart `--space-1`.
- Événement `open-activity`, detail `{ activityId: string | null; key: string }` (`key` = `data-key` de la ligne ou `new-activity`).
- `data-key` d'une ligne de créneau d'admin : `activity-slot:<slotId>` ; attribut `data-activity-id` sur le même bouton.
- `ProgrammeView.byActivity(activityId: string): HTMLElement | null` : la première ligne qui ouvre cette activité.
- `FestScreen` : `section.ds-section` permanente (`h2` « Programme », `div.ds-section__actions` avec « + Nouvelle activité »), régions d'annonce, puis `div.ds-stack` (barre, programme).

- [ ] **Step 1: Write the failing tests**

`ProgrammeView.test.ts` :
```ts
it('shows each day as a named subsection', () => {
  const { programme } = mount()
  expect(programme.className).toBe('ds-sections ds-sections--nested')
  const days = [...programme.querySelectorAll(':scope > section.ds-section')]
  expect(days.map(d => document.getElementById(d.getAttribute('aria-labelledby')!)!.tagName)).toEqual(['H3', 'H3'])
  expect(programme.querySelector('h2')).toBeNull()
})
it('puts the fill and the warning under the title, only « Inscrire » beside it', () => {
  const { programme } = mount()
  const row = slotRow(programme, 'quiz-dim-14')
  expect([...row.querySelectorAll('.ds-list__item > .ds-list__statuses > ds-status')].map(s => s.textContent)).toEqual(['1 / 10', 'il manque 3'])
  expect([...row.children].map(c => c.className)).toEqual(['ds-list__item', 'ds-button ds-button--secondary'])
})
it('an admin opens the activity from its slot; the row says what it shows', () => {
  const { programme } = mount({ admin: true })
  const opened = vi.fn()
  programme.addEventListener('open-activity', e => opened((e as CustomEvent).detail))
  const row = slotRow(programme, 'tournoi-sam-15').querySelector<HTMLButtonElement>('button.ds-list__item--open')!
  expect(row.hasAttribute('aria-label')).toBe(false)
  expect(row.textContent).toMatch(/^Modifier Tournoi, 15:00–17:00 · Tournoi/)
  expect(row.querySelector('.ds-visually-hidden')!.textContent).toBe('Modifier Tournoi, ')
  row.click()
  expect(opened).toHaveBeenCalledWith({ activityId: 'tournoi', key: 'activity-slot:tournoi-sam-15' })
})
it('staff get a static row: no button but « Inscrire », no chevron', () => {
  const { programme } = mount()
  expect(programme.querySelector('button.ds-list__item, .ds-list__item--open')).toBeNull()
})
```
  - Créneau passé, admin : la ligne contient « Terminé », sans `role="group"` ni `aria-label` (interdits sur un bouton) ; staff : inchangé.

`FestScreen.test.ts` :
```ts
it('puts « + Nouvelle activité » in the header of « Programme », for an admin only', () => {
  const section = mount(new MemoryStore(), 'admin').querySelector('programme-filters-bar')!.closest('section.ds-section')!
  expect(section.querySelector(':scope > .ds-section__header h2')!.textContent).toBe('Programme')
  const add = section.querySelector<HTMLButtonElement>('.ds-section__actions [data-key="new-activity"]')!
  expect([add.textContent, add.className, add.hidden]).toEqual(['+ Nouvelle activité', 'ds-button ds-button--secondary', false])
  document.body.replaceChildren()
  expect(mount().querySelector<HTMLButtonElement>('[data-key="new-activity"]')!.hidden).toBe(true)
})
it('keeps the search text, its node and its focus when a new state arrives', …)      // même input, activeElement inchangé
it('gives the focus back to the very slot that opened the drawer', …)                // Tournoi a deux créneaux : celui du dimanche
it('two activities with the same name: each row opens its own', …)                  // ids quiz et quiz2 : activityId du panneau
```
  - `ProgrammeFiltersBar` : hôte `ds-toolbar` au lieu de `ds-stack`. `RegisterInline` : boutons dans `ds-actions`, plus dans `ds-list__actions`.
  - Les tests existants qui cliquent « Modifier Tournoi » passent par la ligne ; ceux d'`adminBar` disparaissent ; « Nouvelle activité » devient « + Nouvelle activité ».
- [ ] **Step 2: Run** `npm test -- src/fest src/design-system` → FAIL sur les nouveaux tests.
- [ ] **Step 3: Implement.** Design system d'abord (classe, test, catalogue, doc). Id du `h3` : à partir du nom du jour, préfixe `fest-day-`. À la fermeture du panneau, ordre du focus : `key` de l'ouverture, puis `byActivity(activityId)`, puis `new-activity`.
- [ ] **Step 4: Run** la même commande → PASS, puis `npm run type-check`.
- [ ] **Step 5: Mesurer dans le navigateur** (scripts dans `.superpowers/e2e/ludi-e2e/ui-spacing`, 360, 390 et 1280 px, deux thèmes) : écarts des Global Constraints ; un titre « 15:00–17:00 · Tournoi de jeux de société » sur 3 lignes au plus à 390 px avec « il manque 1 » ; aucun défilement horizontal avec un nom d'activité de 60 caractères.
- [ ] **Step 6: Commit** `feat(fest): open an activity from its slot in the programme`. **Montrer cette étape à l'utilisatrice**, sans arrêter la suite.

### Task 2: Section « Sans créneau »

**Files:** Modify `src/fest/application/programme/programmeView.ts`, `ProgrammeView.ts`, `FestScreen.ts` ; tests voisins.

**Interfaces — Produces:**
```ts
export interface SlotlessActivity { activityId: string; name: string; location: string | null }
/** Triées par nom (fr) ; suit la recherche sur le nom, ignore les jours. */
export function slotlessActivities(view: FestView, filters: ProgrammeFilters): SlotlessActivity[]
/** « 2 créneaux », « 2 créneaux, 1 activité sans créneau », « 1 activité sans créneau », ou le texte sans résultat. */
export function searchAnnouncement(slots: number, slotless: number): string
```
`data-key` d'une ligne : `activity:<activityId>`, avec `data-activity-id`.

- [ ] **Step 1: Write the failing tests**
```ts
const concert = { id: 'concert', name: 'Concert', location: null, slots: [] }
const view = { ...fixtureFest, activities: [...fixtureFest.activities, concert] }
expect(slotlessActivities(view, { days: new Set(['samedi']), search: '' }).map(a => a.name)).toEqual(['Concert'])
expect(slotlessActivities(view, { days: new Set(), search: 'conc' })).toHaveLength(1)
expect(slotlessActivities(view, { days: new Set(), search: 'léa' })).toEqual([])
expect(searchAnnouncement(2, 1)).toBe('2 créneaux, 1 activité sans créneau')
expect(searchAnnouncement(0, 2)).toBe('2 activités sans créneau')
expect(searchAnnouncement(0, 0)).toBe('Aucun créneau ne correspond à ta recherche.')
```
  - `ProgrammeView`, admin : dernière sous-section, `h3` « Sans créneau » ; la ligne est un `button.ds-list__item--open`, texte `Modifier Concert, Concert` puis « Aucun créneau » en `ds-list__meta` ; le clic émet `{ activityId: 'concert', key: 'activity:concert' }`. Aucune activité sans créneau : pas de section. Staff : jamais de section.
  - `it('a search that finds only an activity without slot shows it to an admin, and says nothing was found to staff')`.
  - `FestScreen` : l'annonce du staff ne compte jamais les activités sans créneau.
  - `FestScreen` : `it('an activity losing its last slot gives the focus to its « Sans créneau » row when the drawer closes')`, et le cas inverse (premier créneau ajouté : focus sur ce créneau).
- [ ] **Step 2: Run** `npm test -- src/fest` → FAIL.
- [ ] **Step 3: Implement.** Même fonction pour construire les deux sortes de lignes qui ouvrent.
- [ ] **Step 4: Run** `npm test -- src/fest` → PASS.
- [ ] **Step 5: Commit** `feat(fest): admins find activities without slot at the end of the programme`.

### Task 3: Panneau d'activité en sections

**Files:**
- Create: `src/shared/edition/shortDay.ts` (et son test)
- Modify: `src/crew/application/planning/format.ts`, `src/fest/adapters/ui/programme/ActivityDrawer.ts` ; tests voisins

**Interfaces — Produces:** `shortDay(day: string): string` (« samedi » → « Sam »), déplacée de `format.ts`, qui la réexporte sous le nom `shortDayLabel`.

- [ ] **Step 1: Write the failing tests**
  - `it('is a column of named sections')` : contenu en `ds-sections` : pile Nom et Lieu ; section « Créneaux » (`h3`) avec liste, avis et bouton en `ds-stack` ; « Supprimer l'activité » dans `ds-actions`. Pour une nouvelle activité, la section est cachée et apparaît une fois l'activité créée, sans déplacer le focus.
  - `it('keeps the day and hours of a slot on one line, its limit below, its buttons together')` : `ds-list__item--line`, titre « Sam 15:00–17:00 », `ds-list__meta` « max 2 » (absent sans maximum), les deux boutons dans `ds-list__actions` ; leurs noms gardent « samedi ».
  - Bouton « + Ajouter un créneau », comme dans le panneau d'un poste.
- [ ] **Step 2: Run** `npm test -- src/fest src/crew src/shared` → FAIL.
- [ ] **Step 3: Implement.** Structure seulement : enregistrement des champs, formulaire de créneau et suppressions inchangés.
- [ ] **Step 4: Run** la même commande → PASS.
- [ ] **Step 5: Commit** `feat(fest): the activity panel in sections, slots readable on a phone`.

### Task 4: Entrées et Fréquentation

**Files:** Modify `src/fest/adapters/ui/entries/EntryCounter.ts`, `src/fest/adapters/ui/attendance/AttendanceView.ts` ; tests voisins.

**Interfaces — Produces:** `EntryCounter.loading: boolean` (accesseur, défaut `false`) : cache les totaux et « Aucune saisie pour l'instant. », garde le formulaire et les saisies « à envoyer ».

- [ ] **Step 1: Write the failing tests**
  - Compteur : hôte `ds-sections` ; pile totaux et formulaire ; section « Dernières saisies » (`h2`) avec sa liste. Correction en ligne : « Enregistrer » et « Annuler » dans `ds-actions`.
  - Fréquentation : hôte `ds-section` nommé « Fréquentation par heure » ; dessous une pile puces, graphique, tableau, « Télécharger (CSV) » dans `ds-actions`.
  - `it('while loading, an entry can be recorded and shows « à envoyer », without totals')`.
  - `it('late messages wait behind an open « Annuler »')` : avec un vrai `ds-toaster` (modèle : « a refused deletion does not cancel… »), supprimer une saisie, puis (a) la saisie en cours de correction disparaît, (b) une correction est refusée : dans les deux cas `DeleteEntry` n'est pas envoyé et « Annuler » la fait revenir.
- [ ] **Step 2: Run** `npm test -- src/fest/adapters/ui/entries src/fest/adapters/ui/attendance` → FAIL.
- [ ] **Step 3: Implement.** `waitForAction: true` sur le message « saisie disparue » et sur les refus de `sendAndTell`. Le toast « Entrée enregistrée » garde son « Annuler » et s'affiche tout de suite, comme aujourd'hui.
- [ ] **Step 4: Run** la même commande → PASS.
- [ ] **Step 5: Commit** `feat(fest): entries and attendance follow the spacing rule`.

### Task 5: Chargement, recherche sans résultat, messages qui attendent

**Files:**
- Create: `src/shared/ui/noResult.ts` (et son test)
- Modify: `src/crew/adapters/ui/planning/noResult.ts`, `ProgrammeView.ts`, `ProgrammeFiltersBar.ts`, `FestScreen.ts`, `src/fest/wireFest.ts` ; tests voisins

**Interfaces — Consumes:** `EntryCounter.loading` (Task 4), `searchAnnouncement` (Task 2).
**Interfaces — Produces:** `CLEAR_FILTERS` et `noResult(text, clearLabel)` dans `src/shared/ui/noResult.ts` (Crew garde `allFilled` et réexporte) ; `ProgrammeFiltersBar.focusSearch(): void` ; `FestScreen.connectionLost: boolean` (défaut `false`), écrit par `onConnectionChange` seulement (`ws.connected` est faux pendant la connexion initiale) ; `online` garde son rôle.

- [ ] **Step 1: Write the failing tests**
  - Avant le premier état : une région `role="status"` permanente dit « Chargement… » ; la section Programme et la Fréquentation sont cachées, le compteur est visible avec `loading`. `connectionLost = true` : « Hors ligne. Les données s'afficheront au retour de la connexion. » Au premier état la région est vide, tout est visible ; une coupure ensuite ne cache rien.
  - `it('a queue read before the first state does not count as data')` : `screen.queue = []` laisse « Chargement… ».
  - Recherche sans résultat : « Aucun créneau ne correspond à ta recherche. » et « Effacer la recherche » ; après le clic, la recherche est vide, les jours choisis restent, le focus est dans le champ.
  - `it('late messages wait behind an open « Annuler »')`, avec un vrai `ds-toaster` : supprimer un créneau, puis (a) passage en liste d'attente, (b) `registrationRefused`, (c) `changeRefused`, (d) refus d'une correction : `RemoveSlotFromActivity` n'est pas envoyé, le message s'affiche après « Annuler ».
  - `wireFest.test.ts` : une connexion en cours ne met pas `connectionLost` ; une coupure le met ; le retour l'enlève.
- [ ] **Step 2: Run** `npm test -- src/fest src/crew src/shared` → FAIL.
- [ ] **Step 3: Implement.** Région et panneaux dans un `ds-stack ds-stack--tight`, pour que la région vide ne prenne pas d'écart.
- [ ] **Step 4: Run** `npm test`, `npm run test:server`, `npm run build` → tout PASS.
- [ ] **Step 5: Commit** `feat(fest): loading and empty states, late messages never cancel an « Annuler »`.

### Task 6: Vérification dans un vrai navigateur, puis démo

**Files:** aucun, sauf correction (test d'abord, puis commit `fix(…)`). Copie de la base, jamais la vraie.

- [ ] **Step 1: Mesurer** les écarts sur les trois onglets et le panneau : 360, 390 et 1280 px, deux thèmes, texte à 200 % ; nom d'activité de 60 caractères, créneau complet avec liste d'attente, 40 activités, base vide. Aucun défilement horizontal, aucun bouton sur du texte.
- [ ] **Step 2: Dérouler les tâches principales** au doigt puis au clavier seul : trouver un créneau et y inscrire quelqu'un, dont l'homonyme ; corriger, désinscrire puis « Annuler » ; créer une activité, la retrouver dans « Sans créneau », lui ajouter un créneau ; valider une entrée et la corriger. Puis chaque échec : nom vide, refus du serveur, hors ligne au démarrage et pendant une inscription, recherche sans résultat.
- [ ] **Step 3: Vérifier le rôle staff** : inscription et recherche présentes, aucune action de gestion.
- [ ] **Step 4: Captures** à regarder une par une, puis relecture finale de la branche par un agent neuf.
- [ ] **Step 5: Démo** : donner les adresses et **attendre la validation** avant toute fusion. Fermer `ludinator-ei1` et `ludinator-kea` après la fusion.
