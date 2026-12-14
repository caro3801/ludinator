# Fest — Programme, inscriptions et configuration des activités (plan 1 sur 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer les onglets Bootstrap Programme / Activités / Créneaux de Fest par un écran Fest du design system (sélecteur « Programme · Entrées · Fréquentation ») : programme avec inscriptions, liste d'attente et montée automatique (hors ligne permis), recherche par nom, configuration des activités par l'admin dans un panneau, noms des participant·es hors du journal et effaçables.

**Architecture:**
- Serveur d'abord, en TDD, commande → événement → projection. Les événements Fest restent des **instantanés d'activité**, mais **sans aucun nom** ; les noms vivent dans une table SQLite `person_names` à côté des événements, écrite **dans la même transaction** que l'événement, et jointe par la projection.
- La réinitialisation d'un module **n'efface plus** d'événements (spec §5.6 ter) : les projections rejouent depuis la dernière réinitialisation.
- Les gestionnaires de commandes reçoivent un **accès en lecture étroit** à l'autre module (jours du festival pour Fest, créneaux Fest pour Crew), construit par `CommandDispatcher`.
- Client : modèle de lecture pur `FestView` (comme `CrewView`), écran `<fest-screen>` en light DOM. Les vues « Entrées » et « Fréquentation » hébergent **l'ancien compteur et l'ancien graphique, inchangés**, jusqu'aux plans 2 et 3.
- Le code pur ou générique utilisé par Crew et Fest est d'abord déplacé dans `src/shared/` (pas d'import de `src/crew/**` depuis `src/fest/**`).

**Tech Stack:** TypeScript, Web Components (light DOM), Vitest + jsdom (`npm test`), Bun + bun:sqlite (`npm run test:server`), design system maison (`src/design-system/`).

**Spec:** `docs/superpowers/specs/2026-12-12-fest-design.md` (§5.1, §5.2, §5.3, §5.6, §5.6 bis, §5.6 ter, §5.7, §5.8 point 1, §6, §8).

**Repérage préalable** (faits du code, chemins et lignes) : `.superpowers/fest-recon/{server,client,crew-patterns,shell-offline-admin}.md` (copie locale, non versionnée). Les implémenteurs peuvent les lire ; en cas d'écart, **le code fait foi**.

## Global Constraints

- TDD strict, un commit par tâche ; `npm test` (jamais `npx vitest` nu), `npm run test:server`, `npm run type-check`, `npm run build` verts avant chaque commit.
- Architecture hexagonale : `src/fest/**` n'importe jamais `src/crew/**` (et inversement) ; le partagé vit dans `src/shared/**`.
- **CQRS + Event Sourcing** : toute écriture passe par commande → événement → projection ; le journal n'est jamais modifié ni supprimé ; les anciens journaux se rejouent (les anciens événements d'activité qui contiennent `personName` se rejouent **sans** que le nom atteigne l'état projeté).
- **Aucun nom de participant·e dans un événement**, quel qu'il soit (y compris les instantanés écrits après une inscription).
- **Jamais hors du design system** : composants et jetons uniquement, aucun attribut `style`, aucune classe Bootstrap dans le nouveau code. Exception tolérée jusqu'aux plans 2/3 : le `<link>` CSS Bootstrap de `fest.html` et les deux anciens composants `fest-entry-counter` / `fest-attendance-chart`, non modifiés.
- Le serveur vérifie le rôle de chaque commande (refus par défaut, `PERMISSIONS`) ; toute nouvelle action Fest est ajoutée à la fois au `switch` de `FestCommandHandler`, à `FEST_ACTIONS` et à `PERMISSIONS.fest` (test de couverture `permissions.test.ts`).
- Inscriptions, désinscriptions et corrections de nom : `ws.send` (file hors ligne permise). « Effacer les noms » : `ws.sendNow` uniquement (jamais en file).
- Rang d'attente = ordre d'arrivée au serveur ; personne n'est jamais rétrogradé·e ; les inscriptions ne ferment jamais (même après l'heure de fin).
- Créneaux Fest : jour stocké comme Crew (nom du jour en minuscules, « samedi ») ; création et modification refusées hors des jours du festival ; rejeu tolérant.
- Textes français exacts tels que fixés ici ; tutoiement ; formes inclusives « ·e ». Cibles ≥ 44 px ; WCAG 2.2 AA ; deux thèmes ; axe sans violation sur chaque nouvel écran et panneau ; boutons indisponibles en `aria-disabled` (jamais `disabled`, motif `guardedButton`).

## Review Focus

1. **Deux téléphones hors ligne inscrivent chacun quelqu'un sur la dernière place.** Au retour du réseau, la seconde inscription arrivée est en attente (rang 1) ; l'écran qui la croyait inscrite affiche le toast « Léa est en liste d'attente (1re) pour Tournoi 15:00 ». Tests : Task 4 (domaine), Task 9 (toast).
2. **Une commande de la file hors ligne est rejouée deux fois** (même id). Le second envoi est refusé, aucune inscription en double, **aucun nom orphelin** dans `person_names`. Tests : Task 2 (transaction), Task 4 (handler). *Remplacé par la décision du 2026-12-14 : le second envoi reçoit un succès idempotent (`{ id, ok: true, duplicate: true }`) sans réexécuter le handler ; toujours aucune inscription en double ni nom orphelin.*
3. **Désinscription puis « Annuler » alors qu'une personne est montée entre-temps.** La personne réinscrite passe en attente en dernière position ; la personne montée reste inscrite. Tests : Task 4, Task 9.
4. **Crew est réinitialisé (jours vidés) alors que des créneaux Fest existent.** Les créneaux restent visibles, groupés sous leur nom de jour sans date ; en créer un nouveau est refusé (« Indique d'abord les jours du festival. ») ; retirer un jour qui porte des créneaux Fest est refusé. Tests : Task 3, Task 7.
5. **Réinitialisation d'un module puis rechargement.** Les événements d'avant la réinitialisation restent dans la base mais n'apparaissent plus dans l'état ; pour Fest, les noms sont effacés. Tests : Task 2.

---

### Task 1: Code partagé — jours du festival, texte, aides d'interface

Déplacement sans changement de comportement, pour que Fest réutilise sans importer Crew.

**Files:**
- Move: `src/crew/domain/edition/editionDays.ts` (+ test) → `src/shared/edition/editionDays.ts` ; `src/crew/domain/utils/dayOrder.ts` (+ test) → `src/shared/edition/dayOrder.ts` ; `src/crew/domain/accounts/normalizeName.ts` (+ test) → `src/shared/text/normalizeName.ts`.
- Create: `src/shared/errors/ValidationError.ts` ; `src/crew/domain/errors/ValidationError.ts` et `src/fest/domain/errors/ValidationError.ts` deviennent des ré-exports de celui-ci (même classe : `instanceof` reste vrai partout).
- Move: `src/crew/adapters/ui/planning/dom.ts` → `src/shared/ui/dom.ts` ; `src/crew/adapters/ui/mySlots/guardedButton.ts` → `src/shared/ui/guardedButton.ts`.
- Generalise: `src/crew/adapters/ui/planning/pendingDeletions.ts` → `src/shared/ui/pendingDeletions.ts` générique ; Crew garde un petit adaptateur avec ses trois sortes (`post`, `slot`, `volunteer`).
- Create: `src/shared/edition/readEditionDays.ts` (+ test).
- Modify: tous les imports (tsc les trouve).

**Interfaces:**
- Produces: mêmes exports qu'avant aux nouveaux chemins ; `class PendingDeletions<Item extends { kind: string; id: string }>` avec `constructor(deps: { send(action: string, payload: unknown): Promise<unknown>; toast(o: ToastOptions): void; changed(): void; command(item: Item): { action: string; payload: unknown }; refusal(err: unknown): string | null })`, `hidden(kind: Item['kind']): ReadonlySet<string>`, `request(item: Item, message: string): void`, `commitAll(): void` (comportement identique à l'actuel : différé, « Annuler », envoi à toute autre fermeture, `commitAll` sur `pagehide`).
- Produces: `readEditionDays(crewState: unknown): string[]` (lit `editionDays` d'un état Crew brut, `[]` si absent ou mal formé, ne garde que les dates ISO).

- [ ] **Step 1:** Test `readEditionDays` : `{ editionDays: ['2026-07-04','x'] }` → `['2026-07-04']` ; `null` → `[]` ; `{}` → `[]`. Test `PendingDeletions` générique : deux sortes, `command` appelé à la fermeture, rien envoyé sur « Annuler », refus → élément restauré et toast. Les tests existants de Crew passent sans changement d'assertion (seuls les imports changent).
- [ ] **Step 2:** `npm test -- src/shared` → FAIL (modules absents).
- [ ] **Step 3:** Déplacer, généraliser, mettre à jour les imports. Aucun fichier de `src/fest` ou `src/shared` n'importe `src/crew`.
- [ ] **Step 4:** Les quatre commandes vertes ; `grep -rn "crew/" src/shared src/fest` ne renvoie rien.
- [ ] **Step 5:** `git commit -m "refactor: move festival days, name matching and UI helpers to shared"`

### Task 2: Journal — réinitialisation sans effacement, registre des noms transactionnel

**Files:**
- Modify: `src/server/EventStore.ts` (+ test), `src/server/application/usecases/ResetModule.ts` (+ test), `src/server/CommandDispatcher.ts` (+ test), `src/server/crew/CrewProjection.ts`, `src/server/fest/FestProjection.ts` (rejeu seulement)

**Interfaces:**
- `EventStore` :
  - table `person_names(registration_id TEXT PRIMARY KEY, name TEXT NOT NULL)` créée au constructeur ;
  - `interface EventEffects { setNames?: { registrationId: string; name: string }[]; deleteNames?: string[]; eraseNames?: boolean }` (exporté) ;
  - `append(event, effects?: EventEffects): void` : insertion de l'événement **et** des effets dans une seule transaction (si l'insertion échoue, aucun effet n'est appliqué) ;
  - `personNames(): ReadonlyMap<string, string>` ;
  - `resetModule(module: string, resetEvent): void` : ajoute l'événement de réinitialisation et, si `module === 'fest'`, vide `person_names`, dans une transaction ; **ne supprime aucun événement**. `clearModule` est supprimé.
  - `replayModuleSinceLastReset(module)` : existant, devient la seule lecture utilisée par les projections ; départage stable des événements de même `occurred_at` par ordre d'insertion (`rowid`).
- `ResetModule.execute(module)` appelle `resetModule`.
- `CommandDispatcher` : `DomainEventBase` gagne `effects?: EventEffects` ; `handle` sépare `effects` de l'événement avant `append({ ...event, id: command.id }, effects)` (les effets ne sont jamais persistés dans `payload`).
- `CrewProjection.rebuild()` et `FestProjection.rebuild()` rejouent `replayModuleSinceLastReset`.

- [ ] **Step 1: Tests**
  - `append` avec `setNames` → `personNames().get('r-1') === 'Léa'` ; deuxième `append` avec le **même id** d'événement et `setNames: [{registrationId:'r-2', name:'Tom'}]` → lève, et `personNames().has('r-2') === false` ;
  - `deleteNames: ['r-1']` retire le nom ; `eraseNames: true` vide la table ;
  - réinitialisation de `crew` : les événements Crew d'avant sont toujours dans la table `events` (compte SQL) mais `CrewProjection.rebuild()` ne les voit plus ; réinitialisation de `fest` : `personNames().size === 0`, réinitialisation de `crew` : noms intacts ;
  - deux événements de même `occurred_at` se rejouent dans l'ordre d'insertion ;
  - dispatcher : un handler espion qui renvoie `{ …, effects: { setNames: [...] } }` → le nom est écrit, et `effects` n'apparaît pas dans le `payload` stocké.
- [ ] **Step 2:** `npm run test:server` → FAIL. **Step 3:** Implémenter. **Step 4:** PASS (les suites existantes, dont `ResetModule.test.ts` et `ConnectionGateway.test.ts`, mises à jour pour le nouveau contrat de réinitialisation).
- [ ] **Step 5:** `git commit -m "feat(server): module reset keeps the journal; transactional person names registry"`

### Task 3: Jours du festival partagés entre Crew et Fest

**Files:**
- Modify: `src/server/CommandDispatcher.ts`, `src/server/fest/FestCommandHandler.ts`, `src/server/crew/CrewCommandHandler.ts`, `src/crew/application/usecases/SetEditionDays.ts` (+ tests), `src/fest/domain/model/TimeWindow.ts` (+ test), `src/fest/application/usecases/AddSlotToActivity.ts` (+ test)

**Interfaces:**
- `new FestCommandHandler(projection, crew: { editionDays(): readonly string[] })` ; `new CrewCommandHandler(projection, fest: { slotDays(): readonly string[] })` (un nom de jour par créneau Fest) ; construits par `CommandDispatcher` avec des fermetures sur l'autre projection, appelées seulement dans les `case` qui en ont besoin.
- Fest `TimeWindow` : comme Crew — jour `trim().toLowerCase()`, heures `HH:MM`, début < fin pour une **nouvelle** saisie ; `fromJSON` tolérant au rejeu.
- `AddSlotToActivity` appelle `assertFestivalDay(editionDays, day)` (partagé, Task 1).
- `SetEditionDays.execute({ dates, posts, currentDates, otherSlotDays: readonly string[] })` : les créneaux Fest comptent avec ceux de Crew dans « Ce jour a encore N créneaux : supprime-les ou déplace-les d'abord. ».

- [ ] **Step 1: Tests**
  - Fest : `AddSlotToActivity { day: 'Samedi ' }` avec jours `['2026-07-04']` → créneau `day: 'samedi'` ; sans jour configuré → « Indique d'abord les jours du festival. » ; `day: 'lundi'` → « Ce jour ne fait pas partie du festival. » ; `startTime: '9h'` → refus ;
  - un ancien journal avec un créneau `day: 'saturday'` se rejoue ;
  - Crew : retirer le 4 juillet alors qu'un créneau Fest est un samedi et aucun créneau Crew → « Ce jour a encore 1 créneau : supprime-les ou déplace-les d'abord. » ; 1 Crew + 2 Fest → « … 3 créneaux … » ;
  - intégration (`FestIntegration.test.ts`) : jours semés par un événement `EditionDaysSet` (comme `CrewIntegration.test.ts`), créneaux sur `samedi`. Les tests existants qui utilisaient `'saturday'` sont mis à jour (`FestCommandHandler`, `FestIntegration`, `ConnectionGateway`).
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(fest): activity slots only on festival days, shared with Crew"`

### Task 4: Inscriptions — noms hors du journal, liste d'attente, montée automatique

**Files:**
- Modify: `src/fest/domain/model/{Registration,TimeSlot,Activity}.ts` (+ tests), `src/fest/domain/events.ts`, `src/fest/application/usecases/{RegisterToActivity,CancelRegistration,UpdateRegistration}.ts` (+ tests), `src/server/fest/FestCommandHandler.ts` (+ test), `src/server/fest/FestProjection.ts` (+ test), `src/server/fest/festPayloads.ts` (+ test), `src/server/fest/FestIntegration.test.ts`

**Interfaces:**
- Instantané d'inscription dans les événements : `{ id, slotId, waitlisted: boolean, promotedAt: string | null }` — **pas de `personName`**. Le domaine valide toujours le nom (1–100 caractères après `trim`) mais ne le sérialise pas.
- `RegisterToActivity` : payload `{ activityId, slotId, registrationId, personName }` ; `registrationId` est choisi par le client (`generateId()`), chaîne non vide ; un `registrationId` déjà connu → `ValidationError('Registration already exists')`. Inscrite si `inscrites < max` (ou pas de max), sinon en attente. Effet : `setNames: [{ registrationId, name }]`.
- `CancelRegistration { activityId, slotId, registrationId }` : retire ; si la personne était **inscrite**, la première en attente (ordre du tableau) devient inscrite avec `promotedAt = now` ; effet `deleteNames: [registrationId]`.
- `UpdateRegistration { …, personName }` : instantané inchangé, effet `setNames`.
- `TimeSlot` : `registeredCount` (non en attente), `promote(now: string)` (privé, boucle tant qu'il y a de la place) ; le domaine reçoit `now: string` en paramètre (testable).
- Projection : chaque inscription projetée `{ id, waitlisted, rank: number | null, promotedAt, personName: string | null }` (`rank` = position 1, 2… parmi les en attente ; `personName` = jointure de `person_names`, `null` si absent) ; chaque créneau `{ …, registeredCount, waitlistCount }`. Un ancien événement qui porte `personName` n'alimente jamais `personName` projeté.

- [ ] **Step 1: Tests**
  - créneau max 2 : Léa, Tom inscrit·es, Inès en attente rang 1, Noé rang 2 ; Tom se désinscrit → Inès inscrite avec `promotedAt` = l'heure passée, Noé rang 1 ;
  - une personne **en attente** se désinscrit → personne ne monte ;
  - sans max → toujours inscrite ;
  - « Annuler » (= nouvelle `RegisterToActivity` avec un nouvel id) après une montée → la personne revient en attente, dernière ;
  - aucun événement stocké ne contient la chaîne « Léa » (requête SQL `payload LIKE '%Léa%'` → 0 ligne) ; l'état projeté montre `personName: 'Léa'` ;
  - même commande rejouée (même id) → succès idempotent (`duplicate: true`, décision du 2026-12-14), une seule inscription, `person_names` ne contient qu'un nom ;
  - payload sans `registrationId` → `bad-request` ;
  - ancien journal avec `personName` dans l'instantané → l'inscription se rejoue avec `personName: null` ;
  - intégration WebSocket : deux clients, inscription sur la dernière place puis une seconde → la seconde est `waitlisted`, `rank: 1`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(fest): waitlist with automatic promotion; participant names outside the journal"`

### Task 5: Configuration des activités et effacement des noms (serveur)

**Files:**
- Create: use cases `UpdateActivityLocation`, `UpdateSlotInActivity`, `RemoveSlotFromActivity`, `ErasePersonNames` sous `src/fest/application/usecases/` (+ tests)
- Modify: `src/fest/domain/events.ts`, `src/fest/domain/model/{Activity,TimeSlot}.ts`, `src/server/fest/FestCommandHandler.ts` (+ test), `FestProjection.ts` (+ test), `festPayloads.ts` (+ test), `src/server/auth/domain/permissions.ts` (+ test)

**Interfaces:**
- `CreateActivity { name, location }` : le lieu est désormais conservé (bogue actuel : il était ignoré). Lieu : `trim`, ≤ 120 caractères, `''` → `null`.
- `UpdateActivityLocation { activityId, location }` → `ActivityLocationUpdated` (instantané).
- `UpdateSlotInActivity { activityId, slotId, day, startTime, endTime, min: number | null, max: number | null }` → `SlotUpdatedInActivity` (instantané) : jour du festival exigé ; `max` < inscrites → `ValidationError('max below registered count')` ; `max` relevé ou retiré → montée (tous si `null`) avec `promotedAt`.
- `RemoveSlotFromActivity { activityId, slotId }` → `SlotRemovedFromActivity` ; effet `deleteNames` des inscriptions du créneau. `DeleteActivity` : effet `deleteNames` de toutes ses inscriptions.
- `min` et `max` : entiers ≥ 1 ou `null` ; `min ≤ max` si les deux sont présents (aussi à l'ajout).
- `ErasePersonNames {}` → `PersonNamesErased` (`aggregateId: null`, `payload: {}`), effet `eraseNames: true` ; la projection l'ignore (l'effacement est dans le registre).
- `PERMISSIONS.fest` : `UpdateActivityLocation`, `UpdateSlotInActivity`, `RemoveSlotFromActivity`, `ErasePersonNames` = admin. Les cinq commandes de sous-compteurs **restent** (retirées au plan 2).

- [ ] **Step 1: Tests**
  - créneau max 2 avec 2 inscrit·es et 1 en attente : max → 3 → l'attente monte ; max → `null` → toute l'attente monte ; max → 1 → refus et état inchangé ;
  - modifier le jour d'un créneau vers un jour hors festival → refus ;
  - supprimer un créneau avec 2 inscrit·es → leurs noms disparaissent de `person_names` ;
  - `ErasePersonNames` → toutes les inscriptions projetées ont `personName: null`, les compteurs ne changent pas ; une inscription faite **après** l'effacement a un nom ;
  - `canExecute('staff','fest','ErasePersonNames') === false`, `canExecute('admin','fest','UpdateSlotInActivity') === true` ;
  - `CreateActivity { name: 'Tournoi', location: 'Grande tente' }` → lieu projeté « Grande tente ».
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(fest): edit activity location and slots, remove slots, erase participant names"`

### Task 6: Client WebSocket — commandes en attente d'envoi

**Files:**
- Modify: `src/client/WsClient.ts` (+ test)

**Interfaces:**
- `export interface PendingCommand { id: EventId; module: string; action: string; payload: unknown; timestamp: number }` ; `pendingCommands(): ReadonlyArray<PendingCommand>` : la file persistée, plus ancienne d'abord, jamais les `sendNow`.
- `CommandRejection` gagne `id?: EventId` et `payload?: unknown`, remplis partout où un refus est signalé.

- [ ] **Step 1: Tests** — hors ligne, deux `send('fest','RegisterToActivity', …)` → `pendingCommands()` les liste dans l'ordre avec leur payload ; après l'accusé du premier, il n'en reste qu'un ; un `sendNow` n'y apparaît jamais ; un refus d'une commande en file → `onCommandRejected` reçoit `id` et `payload`. Les tests existants de refus passent avec `toMatchObject`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(client): list queued commands and identify refused ones"`

### Task 7: Modèle de lecture du Programme

**Files:**
- Create sous `src/fest/application/programme/` : `FestView.ts`, `programmeView.ts`, `withoutPending.ts`, `festRefusals.ts`, `fixtureFest.ts` et leurs tests

**Interfaces:**
- `FestView { activities: ActivityView[]; entryLog: unknown }` ; `ActivityView { id; name; location: string | null; slots: SlotView[] }` ; `SlotView { id; activityId; day; startTime; endTime; min: number | null; max: number | null; registeredCount; waitlistCount; registrations: RegistrationView[] }` ; `RegistrationView { id; personName: string | null; waitlisted; rank: number | null; promotedAt: string | null }`. `toFestView(data: unknown): FestView` : valeurs par défaut tolérantes (anciens instantanés `minParticipants`/`maxParticipants`, champs absents) ; `entryLog` transmis tel quel.
- `programmeView(view: FestView, editionDays: readonly string[], filters: { days: ReadonlySet<string>; search: string }, now: Date): DayGroup[]` ; `DayGroup { day: string; date: string | null; label: string; slots: ProgrammeSlot[] }` ; `ProgrammeSlot { slotId; activityId; activityName; location; startTime; endTime; fill: string; full: boolean; past: boolean; warning: string | null; people: PersonRow[] }` ; `PersonRow { registrationId; name: string; state: string }`.
  - jours par `festivalDays(editionDays, jours des créneaux)` ; créneaux par heure de début ;
  - `fill` : « 12 / 20 », « 12 inscrit·es » sans max, « Complet » au max sans attente, « Complet · 2 en attente » ;
  - `warning` : « il manque N » si `registeredCount < min` ;
  - `state` : « inscrit·e », « en attente (2e) » (« (1re) » pour le premier rang), « monté·e de la liste d'attente à 15:10 » (heure locale de `promotedAt`) ; `name` : le nom, sinon « Nom effacé » ;
  - `past` : fin ≤ `now` quand la date est connue, sinon `false` ;
  - `search` : correspondance sans accents ni casse (`normalizeName`) sur le nom de l'activité (garde tous ses créneaux) ou d'une personne (garde le créneau, et seulement les personnes qui correspondent) ;
- `withoutPendingFest(view, pending: { activities?: ReadonlySet<string>; slots?: ReadonlySet<string> }): FestView` : même référence si rien n'est en attente.
- `festRefusalMessage(err: unknown): string | null` : `null` pour `forbidden` ; textes français déjà écrits par le domaine (jours du festival) tels quels ; `max below registered count` → « Le maximum ne peut pas être inférieur au nombre d'inscrit·es. » ; `Registration already exists` → `null` (doublon de rejeu, silencieux) ; `not found` → « Cet élément n'existe plus. » ; `offline` → « Hors ligne : réessaie une fois reconnecté·e. » ; `connection-lost` → « Connexion perdue, réessaie. » ; sinon « Action impossible. ».
- `fixtureFest` : jours 2026-07-04 (samedi) et 2026-07-05 (dimanche) ; « Tournoi » (lieu « Grande tente ») samedi 15:00–17:00 max 2 : Léa, Tom inscrit·es, Inès en attente (rang 1), Noé en attente (rang 2) ; « Atelier crêpes » (lieu '') samedi 10:00–11:00 sans max : Sam inscrit·e, monté·e à 10:05 ; « Quiz » dimanche 14:00–15:00 max 10 min 4 : 1 inscrit·e ; un créneau « Tournoi » dimanche 15:00–17:00 sans inscription.

- [ ] **Step 1: Tests** (avec `fixtureFest`, `now` en heure locale) : ordre des jours et des créneaux ; « Complet · 2 en attente » pour Tournoi samedi ; « 1 inscrit·e » pour Atelier crêpes ; « il manque 3 » pour Quiz ; états « en attente (1re) », « en attente (2e) », « monté·e de la liste d'attente à 10:05 » ; « Nom effacé » quand `personName: null` ; recherche « ines » → seul Tournoi samedi avec la seule ligne Inès ; recherche « tournoi » → les deux créneaux Tournoi ; `now` = samedi 12:00 → Atelier crêpes `past: true` ; sans jours configurés → groupes par nom de jour, `date: null`, rien de passé ; `festRefusalMessage` pour chaque code listé.
- [ ] **Step 2:** `npm test -- src/fest/application` → FAIL. **Step 3:** Implémenter (fonctions pures). **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(fest): programme read model (fill, waitlist ranks, search, past slots)"`

### Task 8: Écran Fest, mémoire de la vue par appareil, anciens Entrées et Fréquentation

**Files:**
- Create: `src/fest/adapters/ui/FestScreen.ts` (+ test), `src/fest/ports/FestViewStore.ts`, `src/fest/domain/festSection.ts` (+ test), `src/fest/adapters/storage/LocalStorageFestViewStore.ts` (+ test), `src/fest/wireFest.ts` (+ test), `src/fest/wireLegacyEntries.ts` (+ test)
- Modify: `fest.html`, `src/fest/fest.ts`, `src/shell/pages.test.ts`
- Delete: `src/fest/adapters/ui/{FestProgrammeView,FestActivityList,FestActivityForm,FestAddSlotForm,FestEntryForm,sendErrorHandler}.ts` et leurs tests ; `src/fest/ports/{ActivityRepository,EntryLogRepository}.ts` ; `src/fest/adapters/storage/{InMemory,LocalStorage}{Activity,EntryLog}Repository.ts` (+ test)

**Interfaces:**
- `type FestSection = 'programme' | 'entries' | 'attendance'` ; `parseFestSection(value: unknown): FestSection` (inconnu → `'programme'`).
- `interface FestViewStore { load(): FestSection; save(section: FestSection): void }` ; adaptateur localStorage, clé **`ludinator:fest:view`** (par appareil, pas par compte), même forme que `LocalStorageThemeStore` (stockage injectable, erreurs avalées).
- `<fest-screen>` : `h1` visuellement caché « Fest » ; `ds-segmented` « Fest » : `programme` « Programme », `entries` « Entrées », `attendance` « Fréquentation » ; trois volets, seul le choisi visible ; vue initiale = `viewStore.load()`, chaque changement → `viewStore.save()`. Propriétés : `view: FestView`, `editionDays: readonly string[]`, `user: { id; name; role }`, `send`, `toast`, `viewStore`, `pendingRegistrations` (Task 9). Expose `entriesPane` et `attendancePane` (où sont montés les anciens composants) et émet `section-change` `{ section }`.
- `wireLegacyEntries({ counter, chart, ws }): (entryLog: unknown) => void` : reprend tel quel le câblage actuel du compteur (`fest.ts:78-100`, `editionId = CURRENT_EDITION.id`) ; la fonction renvoyée appelle `refresh` des deux composants avec `EntryLog.fromJSON(entryLog)` ou `null` ; les événements `fest-error` deviennent un toast du shell.
- `wireFest(screen, { user, ws })` avec `type FestWs = Pick<WsClient, 'send' | 'sendNow' | 'onState' | 'onConnectionChange' | 'onCommandRejected' | 'pendingCommands' | 'connected'>` : `onState('fest')` → `screen.view = toFestView(data)` et état des anciens composants ; `onState('crew')` → `screen.editionDays = readEditionDays(data)` (l'un ou l'autre peut arriver en premier) ; `screen.send = (a, p) => ws.send('fest', a, p)` ; à chaque `section-change` vers `attendance`, le graphique est rafraîchi avec le dernier journal d'entrées (Chart.js dans un volet caché).
- `fest.html` : `<app-shell>`, `<main class="ds-page"><fest-screen></fest-screen></main>`, script `/src/fest/fest.ts` ; plus d'onglets Bootstrap, de carte flottante, de `#fest-alert`, de `data-requires-role`, ni de script JS Bootstrap ; **le `<link>` CSS Bootstrap reste** (anciens composants, jusqu'au plan 3).
- `fest.ts` : `startApp()` puis `wireFest` (forme de `crew.ts`).

- [ ] **Step 1: Tests**
  - store : rien d'enregistré → `programme` ; `'entries'` enregistré → `entries` ; valeur inconnue → `programme` ; stockage qui lève → `programme` sans exception ;
  - écran : choisir « Entrées » enregistre `entries` ; un nouvel écran avec ce store s'ouvre sur « Entrées » ; seul le volet choisi est visible ;
  - `wireFest` : état `crew` puis `fest`, ou l'inverse → `screen.editionDays` et `screen.view` remplis ; passage à « Fréquentation » → `chart.refresh` appelé avec le dernier journal ;
  - `wireLegacyEntries` : un état avec `entryLog` rafraîchit compteur et graphique ; « + Ajouter » du compteur envoie toujours `AddSubCounter` ;
  - `pages.test.ts` : les tests Bootstrap de `fest.html` (carte flottante, `col-md-4`, `#tab-slots`, trois `data-requires-role`) sont remplacés par : `<main class="ds-page">` contient `<fest-screen>`, aucun `data-bs-toggle`, aucun `position-fixed`, aucun `style=`, pas de `fest-alert`, pas de script JS Bootstrap, le `<link>` CSS Bootstrap présent ;
  - axe sans violation sur l'écran ; aucun attribut `style` dans le rendu de `<fest-screen>`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter ; supprimer les fichiers listés. **Step 4:** PASS, `npm run build` vert.
- [ ] **Step 5:** `git commit -m "feat(fest): design-system Fest screen with per-device last view; legacy counter and chart kept"`

### Task 9: Programme — inscrire, désinscrire, corriger, rechercher, hors ligne

**Files:**
- Create: `src/fest/adapters/ui/programme/ProgrammeView.ts`, `ProgrammeFiltersBar.ts`, `RegisterInline.ts`, `pendingRegistrations.ts` et leurs tests
- Modify: `src/fest/adapters/ui/FestScreen.ts` (+ test), `src/fest/wireFest.ts` (+ test)

**Interfaces:**
- `ProgrammeFiltersBar` : puces de jours (comme le Planning Crew, sans « À compléter ») et champ de recherche « Rechercher une personne ou une activité ».
- Ligne de créneau : « 15:00–17:00 · Tournoi », lieu en meta, `ds-status` avec `fill` (`tone="warning"` quand complet), `warning` s'il existe, classe de ligne passée + « Terminé » si `past` (toujours actionnable) ; bouton « Inscrire » (`aria-label` « Inscrire sur Tournoi samedi 15:00–17:00 ») qui ouvre **sous le créneau** un champ « Nom » + « Valider » + « Fermer » ; liste des personnes dans un `ds-disclosure` « 2 inscrit·es · 2 en attente » avec, par personne, son état, « Corriger » et « Désinscrire ».
- Inscription : `registrationId = generateId()`, `send('RegisterToActivity', { activityId, slotId, registrationId, personName })` ; si le même nom (sans accents ni casse) est déjà sur le créneau, l'envoi attend une confirmation inline « Léa est déjà inscrit·e sur ce créneau, l'inscrire quand même ? » (« Inscrire quand même » / « Annuler »). Après envoi, le champ se vide et garde le focus (enchaîner les noms d'une famille).
- Désinscription : envoi immédiat de `CancelRegistration`, toast « Léa désinscrit·e » avec « Annuler » → `RegisterToActivity` avec le même nom et un **nouvel** `registrationId`.
- Correction : champ inline prérempli → `UpdateRegistration`.
- `PendingRegistrations` (module pur + petit état) : lignes « à envoyer » = `ws.pendingCommands()` filtrées sur `fest/RegisterToActivity` dont le `registrationId` n'est pas encore dans l'état (relu à chaque `onConnectionChange` et à chaque état ; garde les ids accusés jusqu'à ce que l'état les contienne, pour éviter le clignotement) ; chaque ligne « à envoyer » montre le nom tapé et l'état « à envoyer ». Quand un `registrationId` suivi localement apparaît `waitlisted` dans l'état, toast **une fois** « Léa est en liste d'attente (1re) pour Tournoi 15:00 », puis l'id est oublié. Refus d'une inscription en file → la ligne disparaît et toast `registrationRefusalMessage` (sauf `null`) : « Léa non inscrit·e : cet élément n'existe plus. », ou le seul `festRefusalMessage` sans nom (décision du 2026-12-14).

- [ ] **Step 1: Tests**
  - « Inscrire » ouvre le champ sous le bon créneau ; « Valider » envoie `RegisterToActivity` avec les 4 champs et un `registrationId` non vide ; le champ se vide et garde le focus ;
  - nom vide → erreur « Indique un nom. » sous le champ, rien envoyé ;
  - doublon « lea » sur un créneau où « Léa » est inscrite → confirmation affichée, rien envoyé ; « Inscrire quand même » envoie ;
  - « Désinscrire » envoie `CancelRegistration` puis toast « Léa désinscrit·e » ; « Annuler » envoie `RegisterToActivity` avec « Léa » et un id différent ;
  - hors ligne : une inscription en file apparaît « à envoyer » ; à l'arrivée d'un état où elle est `waitlisted` rang 1 → toast exact « Léa est en liste d'attente (1re) pour Tournoi 15:00 », une seule fois ;
  - recherche « ines » → seul le créneau Tournoi samedi, disclosure ouvert sur Inès « en attente (1re) » ;
  - créneau passé : « Terminé » visible et « Inscrire » toujours actif ;
  - staff : aucun bouton « Nouvelle activité » ni « Modifier » ;
  - focus gardé après un nouvel état (clé `data-key`) ; axe sans violation, champ d'inscription ouvert.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(fest): programme with inline registration, waitlist, search and offline sending"`

### Task 10: Panneau Activité (admin)

**Files:**
- Create: `src/fest/adapters/ui/programme/ActivityDrawer.ts`, `activitySlotForm.ts` et leurs tests
- Modify: `src/fest/adapters/ui/FestScreen.ts` (+ test), `src/fest/adapters/ui/programme/ProgrammeView.ts`

**Interfaces:**
- Admin : bouton « Nouvelle activité » en tête du Programme, « Modifier » par activité (`aria-label` « Modifier Tournoi »), qui ouvrent un `ds-drawer` (titre « Nouvelle activité » / nom de l'activité), même mécanique que `PostDrawer` (enregistrement à la sortie du champ, erreur sous le champ, adoption de l'id après `CreateActivity`, « Cette activité n'existe plus. » si elle disparaît, retour du focus à l'ouverture).
- Champs : « Nom », « Lieu » ; créneaux : liste « samedi · 15:00–17:00 · max 20 », « Modifier », « Supprimer » ; « Ajouter un créneau » ; formulaire : « Jour » (liste des jours du festival), « Début », « Fin », « Maximum (facultatif) », « Minimum (facultatif) » ; validation locale : heures, fin après début, entiers ≥ 1, minimum ≤ maximum (« Le minimum doit être inférieur ou égal au maximum. »).
- Modifier un créneau qui a des inscrit·es : avertissement `ds-notice--warning` « 3 inscrit·es, 2 en attente ne seront pas prévenu·es. » au-dessus de « Enregistrer » (liste d'attente comptée à part, omise si vide ; décision du 2026-12-14).
- Sans jours du festival : notice « Indique d'abord les jours du festival. » + lien « Configurer l'édition » vers `/admin.html#edition`, pas d'ajout de créneau.
- Suppression d'un créneau ou d'une activité : différée (`PendingDeletions`, Task 1) ; toast « Créneau supprimé · 3 inscriptions » / « Activité supprimée · 5 inscriptions » (sans inscription : « Créneau supprimé » / « Activité supprimée ») avec « Annuler » ; `pagehide` envoie ce qui attend.

- [ ] **Step 1: Tests** — créer « Tournoi » puis adopter son id ; lieu enregistré à la sortie du champ ; ajout de créneau envoie `AddSlotToActivity` avec `min`/`max` `null` quand vides ; « 0 » au maximum → erreur sous le champ, rien envoyé ; minimum 5 maximum 3 → message exact ; modifier un créneau avec 3 inscrit·es → avertissement exact ; refus serveur « max below registered count » → message français sous « Maximum » ; suppression de créneau → masqué tout de suite, « Annuler » le rétablit sans rien envoyer, sinon `RemoveSlotFromActivity` envoyé ; sans jours → notice et lien ; axe sans violation, panneau ouvert.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(fest): activity drawer for admins (location, slots, limits, deferred deletions)"`

### Task 11: Admin — « Effacer les noms des participant·es »

**Files:**
- Modify: `src/admin/ui/AdminPanel.ts` (+ test)

**Interfaces:**
- Section `h2` « Données personnelles » après « Réinitialiser un module », une ligne « Effacer les noms des participant·es », meta « Les inscriptions restent, sans nom. », bouton danger « Effacer les noms des participant·es ».
- Confirmation inline (motif de la réinitialisation, généralisé : `{ title, body, confirmLabel, run }`, textes de la réinitialisation inchangés) : titre « Effacer les noms des participant·es ? » (espace insécable avant « ? »), texte « Tous les noms d'inscrit·es seront effacés. Les inscriptions restent, mais sans nom. Cette action est irréversible. », boutons « Confirmer l'effacement » / « Annuler ».
- Envoi `ws.sendNow('fest', 'ErasePersonNames', {})` ; succès « Noms effacés » ; `forbidden` → rien ; `offline` → « Hors ligne : effacement impossible. » ; autre → « L'effacement des noms a échoué. ».
- Le texte de confirmation de la réinitialisation de Fest gagne « Les noms des participant·es seront aussi effacés. ».

- [ ] **Step 1: Tests** — la ligne n'existe que pour un admin ; ouvrir la confirmation n'envoie rien ; confirmer envoie une seule fois `('fest','ErasePersonNames',{})` par `sendNow` ; « Annuler » rend le focus au bouton ; hors ligne → message exact et la file `ludinator:queue:*` reste vide ; tests de réinitialisation existants verts ; axe sans violation, confirmation ouverte.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(admin): erase participant names"`

### Task 12: CHECKPOINT — démo et relecture de branche

- [ ] **Step 1:** Keycloak (`KEYCLOAK_PORT=18080 docker compose -p ludinator up -d keycloak`) et `KEYCLOAK_ADMIN_CLIENT_SECRET=ludinator-admin-dev-secret KEYCLOAK_URL=http://localhost:18080 make dev`, sur une **copie** de la base. Scénario :
  1. En admin : réinitialiser Fest (vérifier ensuite que les anciens événements sont toujours dans la base) ; créer « Tournoi » (« Grande tente ») avec un créneau samedi max 2, et « Atelier crêpes » sans max.
  2. Deux onglets staff : l'un reste sur « Entrées » (ancien compteur), l'autre sur « Programme » ; recharger : chacun revient sur sa vue.
  3. Inscrire Léa et Tom, puis Inès (« Complet · 1 en attente ») ; rechercher « ines ».
  4. Désinscrire Tom : Inès « monté·e de la liste d'attente à … » ; « Annuler » : Tom revient en attente.
  5. Couper le serveur Bun, inscrire Noé dans les deux onglets (« à envoyer »), relancer : l'une des deux reçoit le toast de liste d'attente.
  6. En admin : passer le max à 3 (Noé monte) puis à 1 (refus) ; supprimer un créneau puis « Annuler ».
  7. Admin › Effacer les noms : partout « Nom effacé », compteurs inchangés.
  8. Admin › Édition : retirer le samedi → refus « Ce jour a encore N créneaux… ».
- [ ] **Step 2:** S'arrêter, montrer la démo à l'utilisatrice et attendre sa validation. Ensuite : relecture finale de branche sous plusieurs angles, une seule vague de corrections, puis la note des points différés (dont : retrait du `<link>` Bootstrap au plan 3, pas au plan 2 — l'ancien graphique en dépend).
