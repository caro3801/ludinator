# Crew — Planning admin (plan 2 sur 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer les cinq sous-onglets Bootstrap de Crew par un écran **Planning**, avec trois vues (Postes, Bénévoles, Déroulé), des filtres, et des panneaux poste, bénévole, affectation et présence. Le plan ajoute aussi au domaine la présence, le lieu, les jours de l'édition et le non-chevauchement bloquant.

**Architecture:**
- Domaine d'abord, en TDD :
  - le non-chevauchement devient bloquant, avec des fenêtres lues depuis les créneaux ;
  - nouvelles valeurs `Presence`, `location`, jours de l'édition.
- Chaque écriture est une commande qui produit un événement, puis passe dans la projection `crew`, testée d'abord.
- L'écran lit la projection à travers un **modèle de lecture pur** (`src/crew/application/planning/`), testé sans DOM. Les composants (`src/crew/adapters/ui/planning/`) ne font que l'afficher et envoyer des commandes via `ws.send`.
- Les manques du design system (puce de filtre, section repliable, zone de texte) sont comblés en premier.

**Tech Stack:** TypeScript, Web Components (light DOM), Vitest + jsdom (`npm test`), Bun (`npm run test:server`), design system maison (`src/design-system/`).

**Spec:** `docs/superpowers/specs/2026-12-11-crew-planning-design.md` : §5.1 à §5.5, §5.8, §5.9 (lignes du plan 2), §5.10, §5.11 point 2.

**Point de départ :** `main` après la fusion de `ux-keycloak` **et du plan 1 (Comptes)**. Ce plan réutilise :
- du plan 1 : `normalizeName`, `AccountLink`, `accountLinks` dans la projection, le `select.ds-field__input` du design system, et la page Admin avec `<admin-accounts>` ;
- de la phase 4 : `startApp()`, `IS_READONLY` (staff = lecture seule) dans `src/crew/crew.ts`, `PERMISSIONS` / `canExecute`, `ds-notice`.

Si un nom diffère à la fusion, suivre le code fusionné et le noter dans le ledger.

## Global Constraints

- TDD strict, un commit par tâche ; `npm test` (jamais `npx vitest` nu), `npm run test:server`, `npm run type-check`, `npm run build` verts avant chaque commit.
- Architecture hexagonale ; **CQRS + Event Sourcing** : commande → événement → projection, tests d'abord ; les événements existants ne changent pas de forme ; les anciens journaux se rejouent (présence absente = toute la journée, lieu absent = `''`, jours non configurés = `[]`).
- **Jamais hors du design system** : composants et jetons uniquement, aucun attribut `style`, aucune classe Bootstrap dans les nouveaux composants ; à la fin du plan, `index.html` ne charge plus Bootstrap.
- Le serveur vérifie le rôle de chaque écriture, refus par défaut. Toutes les nouvelles commandes de ce plan : **admin seulement** (le plan 3 ouvrira `SetVolunteerPresence` au staff pour lui-même).
- **Non-chevauchement** : deux affectations d'un même bénévole ne se chevauchent jamais (même jour, `début < fin de l'autre` et `fin > début de l'autre`) ; vérifié avec les fenêtres **actuelles** des créneaux, pas la copie stockée dans l'affectation.
- La présence est une **indication** : elle trie et avertit, elle ne bloque jamais `AssignVolunteer`.
- Jour d'un créneau = nom du jour en minuscules (« samedi ») ; date d'un jour de festival = ISO `AAAA-MM-JJ` ; nom du jour d'une date = jour de la semaine en français, minuscules (`2026-07-04` → `samedi`).
- Libellés français exacts tels que fixés dans les tâches. Cibles tactiles ≥ 44 px ; WCAG 2.2 AA ; deux thèmes ; axe sans violation sur chaque nouvel écran.
- Suppression d'un élément (poste, créneau, bénévole) : toast « Annuler » ; la commande de suppression n'est **envoyée qu'à l'expiration du toast** (rien à reconstruire si on annule).

## Review Focus

1. **Un créneau modifié dont l'horaire touche une affectation existante.** Le contrôle de chevauchement utilise le nouvel horaire. Une modification qui créerait un chevauchement est refusée, avec le nom du bénévole en cause. Tests : Task 2 (fenêtre lue depuis le créneau ; `UpdateSlotInPost` refusé).
2. **Un journal ancien qui contient déjà des chevauchements.** Il se rejoue sans erreur, et les créneaux concernés portent « ⚠ Conflit ». Test : Task 2 (projection et `conflicts`) et Task 6 (ligne marquée).
3. **Une présence partielle sur un créneau.** Si le bénévole est là de 14:00 à 17:00 et que le créneau va de 16:00 à 18:00, il n'est pas « disponible » : il est rangé dans « Indisponibles » avec « 14:00–17:00 seulement », et reste affectable en forçant. Test : Task 6 (`pickerGroups`).
4. **Aucun jour configuré dans l'édition.** Les puces de jours viennent des créneaux. Le champ jour d'un créneau reste une saisie libre. L'admin voit la notice « Indique les jours du festival ». Tests : Task 5 (`festivalDays`), Task 7 (notice), Task 8 (champ jour).
5. **Une liste collée qui répète un nom, ou qui contient des lignes blanches et des espaces.** Pour `"Léa\n\n  léa \nTom"`, l'aperçu affiche exactement « 2 nouveaux, 1 déjà présent, 1 ligne vide » (« Léa » et « Tom » sont nouveaux, « léa » est un doublon dans la liste), et deux commandes sont envoyées. Test : Task 6 (`parseVolunteerList`), Task 10 (envoi).

---

### Task 1: Design system — puce de filtre, section repliable, zone de texte

**Files:**
- Create: `src/design-system/components/chip.css`, `src/design-system/components/disclosure.css`, tests de rendu/garde-fous à côté des existants
- Modify: `src/design-system/components/field.css` (`textarea.ds-field__input`), `src/design-system/index.css`, `src/design-system/tokens/tokens.ts` si une paire de contraste est nécessaire (puis `npm run tokens`), catalogue `design-system.html` + son test, `docs/design-system.md`

**Interfaces:**
- **Puce de filtre**, `.ds-chip` :
  - markup : `<button type="button" class="ds-chip" aria-pressed="false">Sam</button>` ;
  - état actif : `aria-pressed="true"` ; le texte passe en gras et une icône `check` apparaît, donc la couleur n'est pas le seul signal ;
  - variante `.ds-chip--warning` pour « À compléter (N) » (icône `warning`) ;
  - groupe : `<div class="ds-chips" role="group" aria-label="Jours">` ;
  - cible de 44 px minimum.
- **Section repliable**, `.ds-disclosure` : `<details class="ds-disclosure"><summary class="ds-disclosure__summary">Indisponibles (3)</summary>…</details>`. Le chevron vient d'un `ds-icon` qui tourne à l'ouverture ; le focus est visible.
- **Zone de texte** : `textarea.ds-field__input`, même rendu que l'input, hauteur minimale de 6 lignes.
- Toute nouvelle couleur doit avoir sa paire de contraste testée dans les deux thèmes.

- [ ] **Step 1: Tests**
  - Le catalogue a trois sections : « Puce de filtre », avec une puce active et une inactive, « Section repliable » et « Zone de texte ».
  - axe ne relève aucune violation dans les deux thèmes.
  - Les garde-fous restent verts : jetons uniquement, aucun attribut `style`.
  - Si un jeton est ajouté, sa paire de contraste est testée.
  - `.ds-chip[aria-pressed="true"]` contient une icône `check`, posée par le markup documenté.
- [ ] **Step 2:** `npm test -- src/design-system` → FAIL. **Step 3:** Implémenter et documenter dans `docs/design-system.md` (sections « Puce de filtre », « Section repliable », zone de texte dans « Champ »). **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(design-system): filter chip, disclosure and textarea"`

### Task 2: Domaine — non-chevauchement bloquant

**Files:**
- Create: `src/crew/domain/model/overlap.ts` (+ test)
- Modify: `src/crew/domain/model/Schedule.ts` (+ test), `src/crew/application/usecases/AssignVolunteer.ts` (+ test), `src/crew/application/usecases/UpdateSlotInPost.ts` (+ test), `src/server/crew/CrewCommandHandler.ts` (+ test), `src/server/crew/CrewProjection.ts` (+ test)

**Interfaces:**
- `type SlotWindows = ReadonlyMap<SlotId, TimeWindow>` : fenêtre actuelle de chaque créneau.
- `findOverlap(volunteerId: VolunteerId, window: TimeWindow, assignments: readonly { volunteerId: VolunteerId; slotId: SlotId }[], windows: SlotWindows, ignoreSlotId?: SlotId): SlotId | null` : premier créneau du bénévole qui chevauche `window`. Les affectations dont le créneau a disparu de `windows` sont ignorées.
- `Schedule.assign(volunteer, slot, windows: SlotWindows)` lève `ConflictError` si `findOverlap` trouve un créneau ; même bénévole sur le même créneau → `ValidationError('already assigned')`.
- `AssignVolunteer.execute({ ..., posts })` : construit `windows` à partir de `posts`.
- `UpdateSlotInPost.execute({ post, slotId, day, startTime, endTime, schedule, posts })` : pour chaque bénévole affecté au créneau modifié, `findOverlap(..., newWindow, ..., ignoreSlotId = slotId)`. Au premier conflit, lève `ConflictError`, dont le message contient l'id du bénévole. Le handler le traduit en erreur de commande, et l'écran affiche le nom.
- `conflictsOf(state: { posts; schedule }): { volunteerId; slotIdA; slotIdB }[]` (dans `overlap.ts`) : conflits calculés avec les fenêtres actuelles. Il remplace `Schedule.getConflicts()` pour l'affichage. `getConflicts` est supprimé s'il n'a plus d'appelant.
- La projection ne change pas de forme. Les journaux qui contiennent des chevauchements se rejouent tels quels.

- [ ] **Step 1: Tests**
  - `findOverlap` :
    - samedi 18:00–20:00 contre samedi 19:00–21:00 → l'autre créneau ;
    - samedi 18:00–20:00 contre samedi 20:00–22:00 → `null` (bord à bord) ;
    - même horaire le dimanche → `null` ;
    - `ignoreSlotId` est respecté.
  - `Schedule.assign` : un chevauchement → `ConflictError`, et rien n'est ajouté.
  - Fenêtre lue depuis le créneau :
    - l'affectation a été créée sur 10:00–12:00, puis le créneau est passé à 18:00–20:00 dans `posts` ;
    - affecter le même bénévole sur 19:00–21:00 → `ConflictError`, alors que la copie stockée (10:00–12:00) ne chevauchait pas.
  - `UpdateSlotInPost` : passer un créneau à un horaire qui chevauche un autre créneau d'un bénévole affecté → `ConflictError`, et aucun événement n'est produit.
  - Handler : `AssignVolunteer` en chevauchement → la commande échoue, et rien n'est ajouté au journal (test d'intégration comme `CrewIntegration.test.ts`).
  - Rejeu :
    - un journal construit à la main avec deux `VolunteerAssigned` qui se chevauchent se rejoue sans erreur ;
    - `conflictsOf` renvoie une entrée.
- [ ] **Step 2:** `npm test -- src/crew` et `npm run test:server` → FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(crew): enforce non-overlapping assignments using current slot times"`

### Task 3: Domaine — présence d'un bénévole

**Files:**
- Create: `src/crew/domain/model/Presence.ts` (+ test), `src/crew/application/usecases/SetVolunteerPresence.ts` (+ test)
- Modify: `src/crew/domain/events.ts`, `src/server/crew/CrewCommandHandler.ts` (+ test), `src/server/crew/CrewProjection.ts` (+ test), `src/server/auth/domain/permissions.ts` (+ test)

**Interfaces:**
- `type Presence = { kind: 'absent' } | { kind: 'allDay' } | { kind: 'range'; from: string; to: string }`. Pour une plage, `from < to`, au format `HH:MM`, sinon `ValidationError`.
- `presenceOn(presences: Readonly<Record<string, Presence>> | undefined, day: string): Presence` : un jour absent de la carte vaut `{ kind: 'allDay' }`.
- `covers(presence: Presence, window: { startTime; endTime }): boolean` : `allDay` → vrai ; `absent` → faux ; `range` → `from <= startTime && endTime <= to`.
- Commande `SetVolunteerPresence { volunteerId, day, presence }` → événement `VolunteerPresenceSet { volunteerId, day, presence }`. Le jour est mis en minuscules, et le bénévole doit exister.
- Projection : `CrewState.presences: Record<VolunteerId, Record<string, Presence>>`, `{}` par défaut. `VolunteerDeleted` retire l'entrée du bénévole.
- `PERMISSIONS.crew.SetVolunteerPresence = ADMIN`.

- [ ] **Step 1: Tests**
  - `covers({kind:'range',from:'14:00',to:'17:00'}, {startTime:'16:00',endTime:'18:00'}) === false` ;
  - même plage pour 14:00–16:00 → `true` ;
  - `presenceOn({}, 'samedi')` → `allDay` ;
  - une plage `17:00`→`14:00` → `ValidationError` ;
  - projection : un `VolunteerPresenceSet` pour `v1 samedi absent`, puis un second pour `v1 samedi allDay` → la dernière valeur gagne ;
  - rejouer un ancien journal → `presences: {}` ;
  - `canExecute('staff','crew','SetVolunteerPresence') === false`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(crew): per-day volunteer presence"`

### Task 4: Domaine — lieu et minimum d'un poste

**Files:**
- Create: `src/crew/application/usecases/UpdatePostLocation.ts`, `UpdatePostMinVolunteers.ts` (+ tests)
- Modify: `src/crew/domain/model/Post.ts` (+ test), `src/crew/domain/events.ts`, handler, projection, permissions (+ tests)

**Interfaces:**
- `Post` gagne `location: string`, qui vaut `''` par défaut. `toJSON` l'inclut. `fromJSON` accepte son absence.
- `UpdatePostLocation { postId, location }` → `PostLocationUpdated { postId, location }`. `location` est débarrassé de ses espaces de bord ; une chaîne vide efface le lieu ; 120 caractères au maximum, sinon `ValidationError`.
- `UpdatePostMinVolunteers { postId, minVolunteers }` → `PostMinVolunteersUpdated { postId, minVolunteers }`. La valeur doit être un entier ≥ 1, comme à la création.
- Projection : les deux événements modifient le poste. `PostCreated` sans `location` donne `''`.
- Les deux commandes sont `ADMIN`.

- [ ] **Step 1: Tests**
  - lieu « Grande tente, côté scène » → enregistré, puis visible dans la projection ;
  - `'  '` → `''` ;
  - 121 caractères → erreur ;
  - minimum `0` → `ValidationError` ;
  - `3` → enregistré ;
  - un ancien `PostCreated` → `location: ''` ;
  - permissions staff → `false` pour les deux.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(crew): post location and editable minimum"`

### Task 5: Domaine — jours de l'édition

**Files:**
- Create: `src/crew/domain/edition/editionDays.ts` (+ test), `src/crew/application/usecases/SetEditionDays.ts` (+ test)
- Modify: `src/crew/domain/events.ts`, handler, projection, permissions (+ tests)

**Interfaces:**
- `dayNameOf(isoDate: string): string` renvoie le nom du jour en français, en minuscules, calculé en UTC pour que le résultat ne dépende pas du fuseau. Exemple : `'2026-07-04'` → `'samedi'`.
- `interface FestivalDay { name: string; date: string | null }`
- `festivalDays(editionDates: readonly string[], slotDays: readonly string[]): FestivalDay[]` :
  - si `editionDates` n'est pas vide : `editionDates` triées, chacune avec `{ name: dayNameOf(d), date: d }` ;
  - sinon : les jours distincts de `slotDays` triés par `compareDays` (existant), avec `date: null`.
- `dateOfDay(days: readonly FestivalDay[], dayName: string): string | null`.
- `SetEditionDays { dates: string[] }` → `EditionDaysSet { dates }` :
  - les dates sont ISO valides, sans doublon, triées par le cas d'usage ;
  - deux dates qui donnent le même nom de jour → `ValidationError('Deux jours portent le même nom')`, parce que les créneaux se repèrent par le nom.
- Projection : `CrewState.editionDays: string[]`, `[]` par défaut.
- `SetEditionDays` est `ADMIN`.

- [ ] **Step 1: Tests**
  - `dayNameOf('2026-07-04') === 'samedi'` et `dayNameOf('2026-07-05') === 'dimanche'` ;
  - `festivalDays(['2026-07-05','2026-07-04'], [])` → samedi puis dimanche, avec leurs dates ;
  - `festivalDays([], ['dimanche','samedi','samedi'])` → `[{name:'samedi',date:null},{name:'dimanche',date:null}]` ;
  - `['2026-07-04','2026-07-11']` → `ValidationError` ;
  - `'2026-02-30'` → `ValidationError` ;
  - projection : `editionDays` est mis à jour ; un ancien journal donne `[]` ;
  - permissions staff → `false`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(crew): festival days configured on the edition"`

### Task 6: Modèle de lecture du Planning

**Files:**
- Create : sous `src/crew/application/planning/`, `CrewView.ts`, `filters.ts`, `postsView.ts`, `volunteersView.ts`, `deroule.ts`, `picker.ts`, `bulkAdd.ts` et leurs tests.

**Interfaces:**
- Consomme : les tâches 2 à 5 (`conflictsOf`, `presenceOn`, `covers`, `festivalDays`), le plan 1 (`normalizeName`).
- `CrewView` est l'état projeté, typé : `{ volunteers; posts (avec location); schedule; presences; editionDays; accountLinks }`. `toCrewView(data: unknown): CrewView` complète les champs absents avec leurs valeurs par défaut.
- `interface PlanningFilters { days: ReadonlySet<string>; todoOnly: boolean; search: string }`. Un ensemble de jours vide veut dire tous les jours. La recherche se fait sur le nom normalisé, par inclusion.
- `slotStatus(view, slotId): { assigned: number; min: number; complete: boolean; conflict: boolean }`.
- `todoCount(view, filters): number` : nombre de créneaux sous le minimum dans les jours filtrés.
- `postsView(view, filters)` renvoie `{ post: { id; name; min; location }; slots: SlotRow[] }[]`.
  - `SlotRow = { slotId; day; startTime; endTime; names: string[]; status }`.
  - Tri : postes par nom, créneaux par jour puis par heure.
  - Avec `todoOnly`, seuls les créneaux incomplets sont gardés, mais un poste **sans aucun créneau** reste listé avec `slots: []`.
  - Un poste dont tous les créneaux sont complets disparaît.
  - La recherche porte sur le nom du poste ou celui d'un affecté.
- `volunteersView(view, filters)` renvoie `{ id; name; hours: number; presenceSummary: string; conflict: boolean }[]`.
  - Tri par nom.
  - `hours` additionne les durées des créneaux affectés, lues sur les fenêtres actuelles.
  - `presenceSummary` liste les jours du festival dans l'ordre ; un jour d'absence est omis. Exemples : `'Sam, Dim 10–18'`, `'Tous les jours'`.
- `deroule(view, filters)` renvoie `{ day; rows: { slotId; postName; startTime; endTime; location; names: string[] }[] }[]`, par jour puis par heure de début.
- `pickerGroups(view, slotId)` renvoie trois groupes :
  - `available` : `{ id; name; hours }[]`, triés par heures puis par nom ;
  - `unavailable` : `{ id; name; hours; reason: string }[]`, où `reason` vaut `'absent·e ce jour'` ou `'14:00–17:00 seulement'` ;
  - `busy` : `{ id; name; reason: string }[]`, où `reason` vaut `'occupé·e : Accueil 18:00–22:00'`.

  Les personnes déjà affectées au créneau n'apparaissent dans aucun groupe.
- `parseVolunteerList(text, existingNames)` renvoie `{ toCreate: string[]; duplicates: number; blankLines: number; summary: string }`.
  - Chaque ligne est débarrassée de ses espaces de bord.
  - Une ligne déjà présente (nom normalisé identique à un bénévole existant ou à une ligne précédente) compte dans `duplicates`.
  - `summary` est exactement « N nouveau(x), M déjà présent(s), K ligne(s) vide(s) » avec l'accord : « 1 nouveau », « 40 nouveaux », « 1 déjà présent », « 2 déjà présents », « 1 ligne vide », « 3 lignes vides ». Une partie à zéro est omise ; si tout est à zéro, « Rien à ajouter ».

- [ ] **Step 1: Tests**, avec des fixtures de quelques postes, bénévoles et affectations, et les valeurs exactes :
  - « Bar », min 3, 18:00–20:00 avec Léa → `status {assigned:1,min:3,complete:false}` ;
  - avec `todoOnly`, un poste « Parking » sans créneau reste listé ;
  - avec `days={'samedi'}`, les créneaux du dimanche sont exclus ;
  - `todoCount` = 5 sur la fixture A ;
  - `hours` de Karim = 6.5 (créneaux de 2 h et 4 h 30) ;
  - `presenceSummary` = `'Sam, Dim 10–18'` pour vendredi absent, samedi toute la journée, dimanche 10:00–18:00 ;
  - `pickerGroups` :
    - Tom (2 h) passe avant Inès (4 h) dans `available` ;
    - Paul, présent 14:00–17:00 pour un créneau 16:00–18:00, est dans `unavailable` avec `'14:00–17:00 seulement'` ;
    - Max, affecté à Accueil 18:00–22:00, est dans `busy` ;
    - Léa, déjà affectée, n'apparaît nulle part ;
  - un chevauchement rejoué → `conflict: true` sur les deux créneaux et sur le bénévole ;
  - `parseVolunteerList("Léa\n\n  léa \nTom", [])` → `toCreate ['Léa','Tom']`, `duplicates 1`, `blankLines 1`, `summary '2 nouveaux, 1 déjà présent, 1 ligne vide'` ;
  - un nom existant « Zoé » et la ligne « zoe » → doublon.
- [ ] **Step 2:** `npm test -- src/crew/application/planning` → FAIL. **Step 3:** Implémenter (fonctions pures). **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(crew): planning read model (views, filters, picker, bulk add)"`

### Task 7: Écran Planning — sous-onglets, vues, filtres et vue Postes

**Files:**
- Create: `src/crew/adapters/ui/planning/CrewPlanningScreen.ts`, `PlanningFiltersBar.ts`, `PostsViewList.ts` (+ tests)
- Modify: `index.html` (zone Crew), `src/crew/crew.ts`

**Interfaces:**
- Consomme : la tâche 6 et la tâche 1 (`.ds-chip`).
- `<crew-planning-screen>` a les propriétés `view: CrewView`, `readonly: boolean` et `send: (action: string, payload: unknown) => Promise<unknown>`. Il émet `open-post` (`detail.postId | null`), `open-volunteer` (`detail.volunteerId | null`) et `assign` (`detail.slotId`).
  - En haut, un `ds-segmented` « Crew » avec `planning` « Planning » et `stats` « Statistiques ».
  - Dans Planning, un `ds-segmented` « Vue » avec `posts` « Postes », `volunteers` « Bénévoles » et `deroule` « Déroulé ».
  - Puis `<planning-filters-bar>` :
    - puces de jours, avec le nom court en capitale (« Ven », « Sam », « Dim ») et le nom complet en `aria-label` ;
    - puce « À compléter (N) », en `.ds-chip--warning` ;
    - champ « Rechercher ».
  - « À compléter » est actif par défaut si `!readonly`. L'état des filtres est partagé entre les trois vues.
  - Si `editionDays` est vide et `!readonly` : notice `ds-notice--info` avec le titre « Indique les jours du festival », le texte « Ils servent aux horaires de « Mes créneaux ». » et le lien « Configurer l'édition » vers `/admin.html#edition`.
- `<posts-view-list>` affiche un bloc par poste.
  - En-tête : un bouton « <nom> » qui émet `open-post`, avec « min N » en meta.
  - Une ligne par créneau : « 18:00–20:00 », les noms, un `ds-status` (`warning` « 1 / 3 », `success` « 3 / 3 », `danger` « ⚠ Conflit » s'il y a un conflit), et le bouton « + Affecter » (`aria-label` « Affecter sur Bar samedi 18:00–20:00 »), absent en lecture seule.
  - Poste sans créneau : « Aucun créneau ».
  - En dernier `.ds-list__add` : « + Nouveau poste » (`open-post` avec `null`), absent en lecture seule.
  - Liste vide, quels que soient les filtres : « Aucun poste pour l'instant. », suivi du bouton.
- `crew.ts` : remplace tout le câblage Bootstrap de Crew. `ws.onState('crew')` → `screen.view = toCrewView(data)`. `send` = `ws.send('crew', …)`, et les erreurs passent par le toaster du shell.

- [ ] **Step 1: Tests** (jsdom, sur la fixture A de la tâche 6) :
  - les deux `ds-segmented` portent les bons libellés ;
  - en admin, « À compléter (5) » a `aria-pressed="true"` ;
  - en lecture seule, la puce n'est pas pressée par défaut et aucun « + Affecter » ni « + Nouveau poste » n'est présent ;
  - un clic sur « Sam » filtre les lignes ;
  - « Parking » affiche « Aucun créneau » ;
  - « + Affecter » émet `assign` avec `slotId` ;
  - un conflit affiche « ⚠ Conflit » ;
  - la notice des jours apparaît quand `editionDays` vaut `[]` ;
  - axe ne relève aucune violation ; aucun attribut `style` ; aucune classe Bootstrap (`btn`, `card`, `nav-link`, `tab-pane`).
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(crew): planning screen with views, filters and posts view"`

### Task 8: Panneau du poste

**Files:**
- Create: `src/crew/adapters/ui/planning/PostDrawer.ts` (+ test)
- Modify: `CrewPlanningScreen.ts` (ouvre un `ds-drawer` sur `open-post`)

**Interfaces:**
- `<post-drawer>`, propriétés `view`, `postId: PostId | null` (`null` = nouveau poste), `send`. Le contenu est posé dans `drawer.body`.
- **Champs**, chacun enregistré à la perte de focus s'il a changé :
  - « Nom » : `CreatePost` pour un nouveau poste, avec le minimum, sinon `UpdatePostName` ;
  - « Minimum » : `UpdatePostMinVolunteers` ;
  - « Lieu » (facultatif, aide « Ex. Grande tente, côté scène ») : `UpdatePostLocation`.
- **Créneaux** :
  - liste « samedi 18:00–20:00 », avec pour chaque créneau les boutons « Modifier » et « Supprimer » (`aria-label` incluant l'horaire) ;
  - « + Ajouter un créneau » ouvre en place trois champs, « Jour », « Début » et « Fin », puis le bouton « Ajouter » → `AddSlotToPost` ;
  - le jour est présélectionné sur celui du dernier créneau ajouté dans ce panneau ;
  - le champ « Jour » est un `select` des jours du festival quand `editionDays` n'est pas vide, sinon une saisie libre.
- **« Copier les créneaux de… »** : un `select` des autres postes et le bouton « Copier » → `CopySlotsToPost` (source = poste choisi, cible = ce poste).
- **Suppressions** : « Supprimer le poste » (bouton danger) et « Supprimer » sur un créneau. Chacune affiche un toast « Poste supprimé » ou « Créneau supprimé » avec l'action « Annuler », et la commande n'est envoyée qu'à l'expiration du toast.
- **Erreurs** : une commande refusée, par exemple pour un chevauchement à la modification d'un créneau, affiche son message dans `.ds-field__error` sous le champ concerné. En cas de `ConflictError`, le texte est « <nom> serait sur deux créneaux en même temps. ».

- [ ] **Step 1: Tests**
  - Ouverture sur « Bar » : les champs sont préremplis.
  - Changer le lieu puis `blur` envoie `UpdatePostLocation {postId, location:'Grande tente'}`.
  - Nouveau poste : la saisie de « Parking » envoie `CreatePost {name:'Parking', minVolunteers:1}`.
  - Ajout de créneau : après un ajout le samedi, le jour suivant est présélectionné sur « samedi » ; l'envoi est `AddSlotToPost` avec les heures saisies.
  - Le champ « Jour » est un `select` quand des jours sont configurés.
  - Suppression : « Supprimer » puis « Annuler » n'envoie rien ; sans annulation, `RemoveSlotFromPost` part après le délai (timers simulés).
  - Copie : envoie `CopySlotsToPost {sourcePostId, targetPostId}`.
  - Refus `ConflictError` : le message s'affiche sous le créneau.
  - axe ne relève aucune violation.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(crew): post drawer (name, minimum, location, slots, copy)"`

### Task 9: Panneau « Affecter »

**Files:**
- Create: `src/crew/adapters/ui/planning/AssignDrawer.ts` (+ test)
- Modify: `CrewPlanningScreen.ts` (ouvre le panneau sur `assign`)

**Interfaces:**
- `<assign-drawer>` a les propriétés `view`, `slotId` et `send`. Le titre du panneau est « Affecter · Bar 18:00–20:00 ».
- **En-tête** : « Samedi · déjà là : Léa · il manque 2 ». Chaque personne déjà là a un bouton « Retirer <nom> » qui envoie `UnassignVolunteer`, avec un toast « Annuler ».
- **Recherche** : un champ « Rechercher un bénévole », qui filtre les trois groupes.
- **« Disponibles (N) »** : une ligne par personne, avec son nom et ses heures en meta (« 2 h », « 6 h 30 »). Un appui envoie `AssignVolunteer {volunteerId, slotId}` et affiche le toast « <nom> affecté·e » avec l'action « Annuler ». L'annulation envoie `UnassignVolunteer` pour l'affectation (`volunteerId`, `slotId`) trouvée dans l'état suivant.
- **`.ds-disclosure` « Indisponibles (N) »**, fermé par défaut :
  - absents et présences partielles : la raison en meta, et le bouton « Affecter quand même » (`aria-label` « Affecter <nom> quand même »). Il affiche une confirmation en place, « <nom> : <raison>. Affecter quand même ? » (ex. « Paul : 14:00–17:00 seulement. Affecter quand même ? »), avec les boutons « Confirmer » et « Annuler » ;
  - personnes occupées : la ligne est désactivée (`aria-disabled="true"`) et la raison est affichée.
- **Fermeture** : le panneau reste ouvert tant qu'il manque quelqu'un. Il se ferme seul quand le minimum est atteint ; le focus revient alors au bouton « + Affecter » d'origine.
- **Refus `ConflictError`** (état périmé) : toast « <nom> est déjà pris sur un créneau qui chevauche. »

- [ ] **Step 1: Tests**, sur la fixture de la tâche 6 :
  - l'ordre des disponibles est Tom puis Inès ;
  - un appui sur Tom envoie `AssignVolunteer {volunteerId:'tom', slotId}` et affiche le toast ;
  - Paul est dans le groupe replié, avec « 14:00–17:00 seulement » ; « Affecter quand même » puis « Confirmer » envoie la commande ;
  - Max est `aria-disabled`, avec la raison ;
  - le panneau se ferme quand un nouvel état atteint le minimum ; le focus revient au déclencheur ;
  - la recherche « in » ne garde qu'Inès ;
  - axe ne relève aucune violation.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(crew): assign drawer sorted by hours with forced assignment"`

### Task 10: Vue Bénévoles, panneau du bénévole, présence et ajout en lot

**Files:**
- Create: `src/crew/adapters/ui/planning/VolunteersViewList.ts`, `VolunteerDrawer.ts`, `PresenceEditor.ts`, `BulkAddVolunteers.ts` (+ tests)
- Modify: `CrewPlanningScreen.ts`

**Interfaces:**
- **`<volunteers-view-list>`** affiche une ligne par bénévole, sous forme de bouton qui émet `open-volunteer` : son nom, puis en meta « 6 h 30 · Sam, Dim 10–18 », et `ds-status danger` « ⚠ Conflit » s'il y a un conflit.

  En fin de liste, deux zones d'ajout, absentes en lecture seule :
  - un champ « Nouveau bénévole » avec le bouton « Ajouter ». Entrée envoie `CreateVolunteer {name}`, vide le champ et garde le focus ;
  - un bouton « Coller une liste ».
- **`<bulk-add-volunteers>`** comprend une zone de texte « Un nom par ligne », un aperçu `role="status"` qui affiche `parseVolunteerList(...).summary`, et le bouton « Ajouter N bénévoles » (désactivé si N = 0). Le clic envoie une commande `CreateVolunteer` par nom, dans l'ordre, puis affiche le toast « N bénévoles ajoutés ». Si une commande échoue, le toast devient « K sur N ajoutés » et la liste des noms restants reste dans la zone.
- **`<volunteer-drawer>`** contient :
  - « Nom » (`UpdateVolunteerName` à la perte de focus) ;
  - « Compte » : « Relié au compte » ou « Aucun compte », en lecture seule, d'après `accountLinks` ;
  - la section « Présence », avec `<presence-editor>` ;
  - « Créneaux » : la liste « samedi · Bar 18:00–20:00 », avec « Retirer » (`UnassignVolunteer`, toast « Annuler ») ;
  - le total « 6 h 30 » ;
  - le bouton danger « Supprimer le bénévole », avec un toast « Annuler » ; la commande n'est envoyée qu'à l'expiration.
- **`<presence-editor>`** a les propriétés `days: FestivalDay[]`, `presences` et `onChange(day, presence)`. Il affiche une ligne par jour, avec un `ds-segmented` (`absent` « Absent », `allDay` « Toute la journée », `range` « De… à… »). Le choix `range` affiche deux champs heure, « De » et « À ». Chaque changement valide envoie `SetVolunteerPresence`. Si l'heure de fin est avant celle de début, l'erreur « L'heure de fin doit suivre l'heure de début. » s'affiche et rien n'est envoyé.

- [ ] **Step 1: Tests**
  - La ligne de Karim affiche « 6 h 30 · … ».
  - L'ajout à la chaîne envoie « Léa » puis « Tom » ; le focus reste dans le champ.
  - Liste collée : avec `"Léa\n\n  léa \nTom"`, l'aperçu affiche exactement « 2 nouveaux, 1 déjà présent, 1 ligne vide » ; le bouton « Ajouter 2 bénévoles » envoie deux `CreateVolunteer`.
  - Présence :
    - le dimanche passé à « De… à… » 10:00–18:00 envoie `SetVolunteerPresence {volunteerId, day:'dimanche', presence:{kind:'range',from:'10:00',to:'18:00'}}` ;
    - 18:00→10:00 affiche l'erreur et n'envoie rien.
  - « Retirer » envoie `UnassignVolunteer`.
  - « Aucun compte » s'affiche sans lien.
  - axe ne relève aucune violation.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(crew): volunteers view, volunteer drawer, presence and bulk add"`

### Task 11: Déroulé, Statistiques au design system, retrait de l'ancien Crew

**Files:**
- Create: `src/crew/adapters/ui/planning/DerouleView.ts` (+ test)
- Rewrite: `src/crew/adapters/ui/CrewStatsView.ts` (+ test), qui lit `CrewView` et n'utilise que le design system
- Delete:
  - `CrewVolunteerForm`, `CrewVolunteerList`, `CrewEditVolunteerNameForm`, `CrewPostForm`, `CrewPostList`, `CrewAddSlotForm`, `CrewEditSlotForm`, `CrewEditPostNameForm`, `CrewCopySlotsForm`, `CrewAssignForm`, `CrewPlanningView`, `CrewCalendarView`, `CrewScheduleView` et `CrewVolunteerPlanningView`, avec leurs tests ;
  - les ports, dépôts en mémoire et cas d'usage client qui n'ont plus d'appelant (vérifier avec `grep`) ;
  - les cas d'usage utilisés par le serveur restent.
- Modify: `index.html` (plus de CSS ni de JS Bootstrap, plus de `tab-pane`), `src/shell/pages.test.ts`

**Interfaces:**
- **`<deroule-view>`** :
  - un `h2` par jour : « Samedi », suivi de la date si elle est connue (« Samedi 4 juillet ») ;
  - des lignes « 18:00–20:00 · Bar · Grande tente · Léa, Tom » ;
  - en admin, un appui émet `assign` ; en lecture seule, les lignes ne sont pas interactives.
- **Statistiques** :
  - « Heures par bénévole » : une liste avec le nom et les heures, triée par heures décroissantes ;
  - « Remplissage des postes » : une liste avec le nom du poste et un `ds-status` « 7 / 9 créneaux complets ».

- [ ] **Step 1: Tests**
  - `deroule` : l'ordre par heure est respecté, le lieu est affiché, la date suit le jour quand `editionDays` est configuré.
  - `CrewStatsView` : Karim apparaît en premier avec « 6 h 30 ».
  - `pages.test.ts` : `index.html` ne référence ni `bootstrap` ni `tab-pane`.
  - Aucun fichier ne référence plus les éléments supprimés (`crew-assign-form`, etc.).
  - axe ne relève aucune violation.
  - Toutes les suites passent, ainsi que la build.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter et supprimer. **Step 4:** PASS. `curl` sur `/` renvoie 200 (serveur Bun).
- [ ] **Step 5:** `git commit -m "feat(crew): déroulé and design-system statistics; remove the Bootstrap Crew screens"`

### Task 12: Page Admin — section « Édition »

**Files:**
- Create: `src/admin/ui/AdminEdition.ts` (+ test)
- Modify: `src/admin/ui/AdminPanel.ts` (insère `<admin-edition id="edition">`, admin seulement), `src/admin/admin.ts` (lui passe l'état Crew et `ws`)

**Interfaces:**
- `<admin-edition>` a les propriétés `editionDays: string[]` et `ws`.
  - Titre `h2` « Édition ». Le libellé de l'édition vient de `CURRENT_EDITION.label`.
  - Liste des jours, une ligne par date : « samedi 4 juillet 2026 », avec un bouton « Retirer » (`aria-label` « Retirer samedi 4 juillet 2026 »).
  - Champ date « Ajouter un jour » et bouton « Ajouter ».
  - Chaque changement envoie `SetEditionDays {dates}` avec la liste complète, et affiche le toast « Jours du festival enregistrés ».
  - Un refus affiche son message sous le champ, par exemple « Deux jours portent le même nom ».
  - Le fragment `#edition` amène le focus sur le titre de la section.

- [ ] **Step 1: Tests**
  - Ajouter `2026-07-04` puis `2026-07-05` envoie `SetEditionDays {dates:['2026-07-04','2026-07-05']}`.
  - « Retirer » envoie la liste sans la date retirée.
  - L'affichage est « samedi 4 juillet 2026 ».
  - Un refus fait apparaître le message.
  - axe ne relève aucune violation ; aucun attribut `style`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(admin): edition days section"`

### Task 13: CHECKPOINT — démo et relecture de branche

- [ ] **Step 1:** `make keycloak` et `make dev`, connexion en admin. Scénario :
  1. Dans Admin › Édition, ajouter le samedi 4 et le dimanche 5 juillet 2026.
  2. Dans Crew › Planning › Bénévoles, coller une liste de 10 noms et vérifier l'aperçu.
  3. Créer « Bar » (min 3, lieu « Grande tente ») avec deux créneaux le samedi.
  4. Ouvrir « + Affecter » et vérifier :
     - le tri par heures ;
     - un absent qu'on affecte en forçant ;
     - un bénévole occupé, grisé ;
     - la fermeture automatique quand le minimum est atteint.
  5. Modifier un horaire pour provoquer un chevauchement : le refus est affiché.
  6. Ouvrir le Déroulé, puis les Statistiques.
  7. Se connecter en staff : tout est en lecture seule.
- [ ] **Step 2:** S'arrêter, montrer la démo à l'utilisatrice et attendre sa validation. Ensuite : relecture finale de branche sous plusieurs angles, une seule vague de corrections, puis la note des points différés.
