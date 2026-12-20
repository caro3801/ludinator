# Fest — Compteur d'entrées (plan 2 sur 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer l'ancien compteur à sous-compteurs par **un compteur unique** partagé par l'accueil : une saisie = un groupe (adultes, enfants) avec l'heure du clic, « Annuler », les 3 dernières saisies de l'accueil corrigeables, hors ligne permis ; supprimer sous-compteurs et familles du domaine.

**Architecture:**
- Serveur d'abord, en TDD : trois commandes fines `RecordEntry`, `CorrectEntry`, `DeleteEntry` → événements `EntryRecorded`, `EntryCorrected`, `EntryDeleted` → projection `entries`. Les anciens événements de sous-compteurs sont ignorés au rejeu.
- L'heure du clic vient du téléphone (`recordedAt`, millisecondes) ; le serveur la borne : futur → heure du serveur ; antérieure à la dernière réinitialisation de Fest → refus.
- Client : modèle de lecture pur `entriesView` (totaux, 3 dernières saisies) qui **superpose les saisies encore en file** (`ws.pendingCommands()`, plan 1) ; vue `<entry-counter>` du design system dans le volet « Entrées » de `<fest-screen>`.
- L'ancien graphique de Fréquentation (remplacé au plan 3) continue de fonctionner grâce à un petit adaptateur qui lui présente les nouvelles saisies sous son ancienne forme.

**Tech Stack:** TypeScript, Web Components (light DOM), Vitest + jsdom (`npm test`), Bun + bun:sqlite (`npm run test:server`), design system maison.

**Spec:** `docs/superpowers/specs/2026-12-12-fest-design.md` (§5.4, §5.6, §5.6 ter, §5.7, §5.8 point 2, §6, §8).

**Point de départ :** `main` **après la fusion du plan 1 Fest** (`docs/superpowers/plans/2026-12-13-fest-programme.md`). Ce plan réutilise du plan 1 : `<fest-screen>` et son volet `entriesPane`, `wireFest`, `wireLegacyEntries`, `WsClient.pendingCommands()` et le refus enrichi (`id`, `payload`), `EventStore.append(event, effects)`, la réinitialisation sans effacement et `replayModuleSinceLastReset`, les ports de lecture construits par `CommandDispatcher`, `src/shared/ui/{dom,guardedButton,pendingDeletions}.ts`, `festRefusalMessage`. **Avant d'exécuter, relire ce plan contre le code fusionné** : si un nom diffère, suivre le code et le noter dans le ledger.

## Global Constraints

- TDD strict, un commit par tâche ; `npm test` (jamais `npx vitest` nu), `npm run test:server`, `npm run type-check`, `npm run build` verts avant chaque commit.
- Hexagonal : `src/fest/**` n'importe jamais `src/crew/**` ; le partagé vit dans `src/shared/**`.
- **CQRS + Event Sourcing** : commande → événement → projection ; journal jamais modifié ni supprimé ; un journal contenant d'anciens événements de sous-compteurs se rejoue sans erreur (ils sont ignorés).
- **Jamais hors du design system** pour le nouveau code ; l'ancien graphique (`fest-attendance-chart`) reste tel quel jusqu'au plan 3, avec le `<link>` CSS Bootstrap de `fest.html`.
- Compteur **hors ligne** : `RecordEntry`, `CorrectEntry`, `DeleteEntry` partent par `ws.send` (file). Les totaux affichés incluent les saisies en file.
- Une saisie : `adults` et `children` entiers de 0 à 99, **au moins 1 personne** ; défaut 1 adulte, 0 enfant.
- Heure du clic : `recordedAt` en millisecondes depuis l'époque, choisie au clic. D'abord, sur l'heure du téléphone : antérieure à la dernière réinitialisation de Fest → refusée. Ensuite seulement : plus de **5 minutes** dans le futur ou plus de **12 heures** dans le passé par rapport au serveur → remplacée par l'heure du serveur (décision du 2026-12-20).
- Les 3 dernières saisies sont **celles de toute l'accueil** (tous comptes) ; n'importe qui peut les corriger ou les supprimer.
- Boutons −/+ : `<ds-stepper>` (cibles `--target-large`, ≥ 52 px). WCAG 2.2 AA, deux thèmes, axe sans violation ; boutons indisponibles en `aria-disabled`.
- Textes français exacts tels que fixés ici ; tutoiement.

## Review Focus

1. **Un téléphone saisit 10 groupes hors ligne, puis se reconnecte.** Les totaux montrent les 10 groupes dès la saisie ; après synchronisation, ils ne sont **pas** comptés deux fois (la saisie en file disparaît quand l'état la contient). Tests : Task 3.
2. **Un téléphone resté hors ligne depuis la répétition se reconnecte après la réinitialisation.** Ses anciennes saisies sont refusées, le toast le dit une seule fois, les totaux du nouveau festival ne bougent pas. Tests : Task 1, Task 4.
3. **Deux personnes corrigent la même saisie.** La dernière correction arrivée gagne ; aucun état intermédiaire cassé. Tests : Task 1.
4. **Téléphone à l'heure fausse (2 h d'avance).** La saisie compte à l'heure du serveur. Tests : Task 1.
5. **Rejeu de la même commande (même id).** Une seule saisie ; aucun double comptage. Tests : Task 1.

---

### Task 1: Saisies d'entrée côté serveur

**Files:**
- Create: `src/fest/domain/model/Entry.ts` (+ test), use cases `RecordEntry.ts`, `CorrectEntry.ts`, `DeleteEntry.ts` sous `src/fest/application/usecases/` (+ tests)
- Modify: `src/fest/domain/events.ts`, `src/server/EventStore.ts` (+ test), `src/server/CommandDispatcher.ts`, `src/server/fest/FestCommandHandler.ts` (+ test), `src/server/fest/FestProjection.ts` (+ test), `src/server/fest/festPayloads.ts` (+ test), `src/server/auth/domain/permissions.ts` (+ test), `src/server/fest/FestIntegration.test.ts`

**Interfaces:**
- `Entry { id: string; adults: number; children: number; recordedAt: number }` ; `Entry.create({ id, adults, children, recordedAt })` valide : entiers 0–99, `adults + children ≥ 1` → sinon `ValidationError('An entry counts at least one person')` / `ValidationError('Counts must be integers from 0 to 99')`.
- `EventStore.lastResetAt(module: string): string | null` (ISO de la dernière `ModuleResetInitiated` du module).
- `FestCommandHandler` reçoit un troisième port `clock: { now(): number; lastFestResetAt(): number | null }` (construit par `CommandDispatcher` ; tests : horloge fixe).
- `RecordEntry { entryId, adults, children, recordedAt }` → `EntryRecorded { entryId, adults, children, recordedAt }` (`aggregateId: 'entries'`) :
  - d'abord, sur l'heure du téléphone (non bornée) : `recordedAt < lastFestResetAt` → `ValidationError('Entry recorded before the last reset')` ;
  - puis `recordedAt > now + 300 000` (`MAX_CLOCK_AHEAD_MS`) ou `recordedAt < now − 43 200 000` (`MAX_CLOCK_BEHIND_MS`, 12 h ; décision du 2026-12-20) → `recordedAt = now` ;
  - `entryId` déjà connu → `ValidationError('Entry already exists')`.
- `CorrectEntry { entryId, adults, children }` → `EntryCorrected` ; inconnue → `ValidationError('Entry not found')`.
- `DeleteEntry { entryId }` → `EntryDeleted` ; inconnue → `ValidationError('Entry not found')`.
- Projection : `entries: { id, adults, children, recordedAt }[]` triées par `recordedAt` croissant (même valeur : ordre d'arrivée) ; `EntryCorrected` remplace les comptes ; `EntryDeleted` retire.
- Payloads (`festPayloads.ts`) : `entryId` chaîne non vide ; `adults`, `children` entiers ≥ 0 ; `recordedAt` entier ≥ 0.
- `PERMISSIONS.fest` : `RecordEntry`, `CorrectEntry`, `DeleteEntry` = admin et staff.

- [ ] **Step 1: Tests**
  - `RecordEntry { entryId:'e-1', adults:2, children:1, recordedAt: T }` → projection `entries[0]` = `{ id:'e-1', adults:2, children:1, recordedAt:T }` ;
  - `adults:0, children:0` → refus ; `adults:100` → refus ; `adults:1.5` → `bad-request` ;
  - horloge `now = T`, `recordedAt = T + 2 h` → enregistrée à `T` ; `T + 4 min` → gardée ; `T − 12 h` → gardée ; `T − 12 h − 1 ms` ou `0` sans réinitialisation → enregistrée à `T` ; réinitialisation à `T − 10 h`, `recordedAt = T − 20 h` (ou `0`) → refus ; réinitialisation à `T − 30 h`, `recordedAt = T − 20 h` → enregistrée à `T` ;
  - réinitialisation de Fest à `R`, `recordedAt = R − 1` → refus « Entry recorded before the last reset », journal inchangé ;
  - même commande rejouée (même id d'événement) → refus, une seule saisie ; autre commande avec le même `entryId` → « Entry already exists » ;
  - deux `CorrectEntry` successifs → la projection garde le second ;
  - `DeleteEntry` puis `CorrectEntry` du même id → « Entry not found » ;
  - `canExecute('staff','fest','RecordEntry') === true`.
- [ ] **Step 2:** `npm run test:server` → FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(fest): entry counter records, corrections and deletions with click time"`

### Task 2: Retirer sous-compteurs et familles

**Files:**
- Delete: `src/fest/domain/model/EntryLog.ts` (+ test), use cases `AddSubCounter`, `RemoveSubCounter`, `RecordSubCounterEntries`, `UpdateSubCounterBatch`, `DeleteSubCounterBatch` (+ tests), `src/fest/adapters/ui/FestEntryCounter.ts` (+ test)
- Modify: `src/fest/domain/events.ts` (retire les 5 événements), `src/server/fest/FestCommandHandler.ts` (+ test), `FestProjection.ts` (+ test : l'ancienne branche `entryLog` disparaît), `festPayloads.ts` (+ test), `src/server/auth/domain/permissions.ts` (+ test), `src/server/fest/FestIntegration.test.ts`, `src/shell/adapters/ui/AppShell.test.ts` (commande d'exemple `AddSubCounter` → `RecordEntry`), `src/fest/wireLegacyEntries.ts` (+ test), `src/fest/adapters/ui/FestScreen.ts`

**Interfaces:**
- L'état Fest projeté n'a plus `entryLog` ; il a `entries` (Task 1).
- `wireLegacyEntries` devient `wireLegacyAttendance({ chart }): (entries: readonly EntryJSON[]) => void` : présente au graphique `{ allBatches: entries.map(e => ({ timestamp: e.recordedAt, adults: e.adults, children: e.children })) }`. Le graphique et `bucketBatches` ne changent pas.
- Le volet « Entrées » de `<fest-screen>` est vide à la fin de cette tâche (rempli Task 4).
- Les actions de sous-compteurs ne sont plus dans `PERMISSIONS` : refus par défaut.

- [ ] **Step 1: Tests**
  - un journal qui contient `SubCounterAdded`, `EntriesRecorded`… puis `EntryRecorded` se rejoue : seule la nouvelle saisie apparaît ;
  - `canExecute('admin','fest','AddSubCounter') === false` ;
  - `wireLegacyAttendance` : deux saisies → `chart.refresh` reçoit `allBatches` avec `timestamp` = `recordedAt` ;
  - `grep -rn "SubCounter\|families" src` ne renvoie que des tests de rejeu d'anciens journaux.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter, supprimer. **Step 4:** PASS, `npm run build` vert.
- [ ] **Step 5:** `git commit -m "refactor(fest): drop sub-counters and families from the entry domain"`

### Task 3: Modèle de lecture du compteur

**Files:**
- Create sous `src/fest/application/entries/` : `entriesView.ts`, `fixtureEntries.ts` et leurs tests
- Modify: `src/fest/application/programme/FestView.ts` (+ test) — `FestView.entries`, `src/fest/application/programme/festRefusals.ts` (+ test)

**Interfaces:**
- `FestView.entries: EntryView[]` (`{ id, adults, children, recordedAt }`), défaut `[]`.
- `entriesView(entries: readonly EntryView[], queued: readonly PendingCommand[], pendingDeletions: ReadonlySet<string>): { total: number; adults: number; children: number; latest: LatestEntry[] }` ; `LatestEntry { id; time: string; label: string; adults; children; queued: boolean }` :
  - superpose dans l'ordre de la file : `RecordEntry` dont l'`entryId` n'est pas encore dans `entries` (ajoutée, `queued: true`), `CorrectEntry` (comptes remplacés), `DeleteEntry` (retirée) ; retire aussi les ids de `pendingDeletions` ;
  - `latest` = les 3 plus récentes par `recordedAt`, plus récente d'abord ; `time` = heure locale « 14:32 » ; `label` : « 2 adultes, 1 enfant », « 1 adulte », « 3 enfants ».
- `festRefusalMessage` gagne : `Entry recorded before the last reset` → « Saisie d'avant la réinitialisation, ignorée. » ; `Entry already exists` → `null` ; `Entry not found` → « Cette saisie n'existe plus. » ; `An entry counts at least one person` → « Ajoute au moins une personne. ».

- [ ] **Step 1: Tests** (fixture : 5 saisies dont une de 2 adultes 1 enfant à 14:32) : totaux exacts ; `latest` ordre et libellés exacts ; une `RecordEntry` en file s'ajoute aux totaux avec `queued: true` ; **la même saisie présente à la fois dans la file et dans `entries` n'est comptée qu'une fois** ; une `DeleteEntry` en file la retire ; une `CorrectEntry` en file change les comptes ; un id dans `pendingDeletions` est retiré.
- [ ] **Step 2:** `npm test -- src/fest/application` → FAIL. **Step 3:** Implémenter (pur). **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(fest): entry counter read model with queued entries"`

### Task 4: Vue « Entrées »

**Files:**
- Create: `src/fest/adapters/ui/entries/EntryCounter.ts` (+ test) ; si le design system n'a pas de chiffres clés : `src/design-system/components/figures.css` (+ test, catalogue « Chiffres clés », `docs/design-system.md`)
- Modify: `src/fest/adapters/ui/FestScreen.ts` (+ test), `src/fest/wireFest.ts` (+ test)

**Interfaces:**
- `.ds-figures` (si absent) : liste de chiffres clés, chaque élément = libellé + grand nombre (`font-size` en jeton, `tabular-nums`), contraste vérifié dans les deux thèmes.
- `<entry-counter>` : propriétés `view: FestView`, `send`, `toast`, `pendingCommands: () => readonly PendingCommand[]`, `now: () => number` (défaut `Date.now`).
  - en haut : `.ds-figures` « Total », « Adultes », « Enfants » ;
  - deux `<ds-stepper>` « Adultes » (value 1) et « Enfants » (value 0), min 0, max 99 ;
  - bouton primaire « Valider l'entrée · N pers. » (N = adultes + enfants) ; N = 0 → `aria-disabled` et texte « Ajoute au moins une personne. » sous les steppers ;
  - validation : `entryId = generateId()`, `send('RecordEntry', { entryId, adults, children, recordedAt: now() })`, steppers remis à 1 / 0, focus sur « Adultes » ; toast « Entrée enregistrée · 3 pers. » avec « Annuler » → `send('DeleteEntry', { entryId })` ;
  - `h2` « Dernières saisies » ; liste des 3 `latest` « 14:32 · 2 adultes, 1 enfant » (+ « à envoyer » si `queued`), boutons « Modifier » (`aria-label` « Modifier la saisie de 14:32 · 2 adultes, 1 enfant ») et « Supprimer » (`aria-label` « Supprimer la saisie de 14:32 · 2 adultes, 1 enfant ») : l'heure et le groupe, car plusieurs groupes peuvent entrer dans la même minute (WCAG 2.4.6) ; « Modifier » ouvre sur la ligne (titre « Saisie de 14:32 · 2 adultes, 1 enfant ») deux steppers préremplis nommés à part de ceux du formulaire (« Adultes (saisie de 14:32) », « Enfants (saisie de 14:32) » : jamais deux « Augmenter Adultes » sur la page) + « Enregistrer » / « Annuler » → `CorrectEntry` ; « Supprimer » = suppression différée (`PendingDeletions`, toast « Saisie supprimée » + « Annuler ») ;
  - liste vide → « Aucune saisie pour l'instant. ».
- `wireFest` : `counter.send = (a, p) => ws.send('fest', a, p)` ; relit `pendingCommands` à chaque `onConnectionChange` et à chaque état ; un refus de `RecordEntry` en file → toast `festRefusalMessage` (une seule fois par refus).

- [ ] **Step 1: Tests**
  - « Valider l'entrée · 1 pers. » au départ ; +1 adulte +2 enfants → « Valider l'entrée · 4 pers. » ;
  - valider envoie `RecordEntry` avec `adults:2, children:2`, un `entryId` non vide et `recordedAt` = `now()` ; steppers revenus à 1 / 0 ; toast « Entrée enregistrée · 4 pers. » ; « Annuler » envoie `DeleteEntry` avec le même `entryId` ;
  - 0 adulte 0 enfant → bouton `aria-disabled`, message exact, rien envoyé ;
  - hors ligne : la saisie en file s'ajoute aux totaux et apparaît « à envoyer » ;
  - « Modifier » sur la ligne de 14:32 puis « Enregistrer » envoie `CorrectEntry` ; « Supprimer » masque la ligne, « Annuler » la rétablit sans rien envoyer ;
  - refus « Entry recorded before the last reset » → toast « Saisie d'avant la réinitialisation, ignorée. » ;
  - cibles −/+ ≥ 52 px (classe et jeton `--target-large`) ; axe sans violation, ligne en modification ouverte ; aucun attribut `style`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS, `npm run build` vert.
- [ ] **Step 5:** `git commit -m "feat(fest): single shared entry counter with undo and last entries"`

### Task 5: CHECKPOINT — démo et relecture de branche

- [ ] **Step 1:** Keycloak et `make dev` (comme au plan 1), sur une **copie** de la base. Scénario :
  1. En admin : réinitialiser Fest ; Fréquentation (ancien graphique) vide.
  2. Deux onglets staff sur « Entrées » : saisir 2 adultes 1 enfant dans l'un → les totaux changent dans les deux ; « Annuler » ; refaire.
  3. Corriger une des 3 dernières saisies depuis l'autre onglet ; en supprimer une puis « Annuler ».
  4. Couper le serveur Bun, saisir 3 groupes (« à envoyer », totaux à jour), relancer : pas de double comptage.
  5. « Fréquentation » : l'ancien graphique montre les saisies.
- [ ] **Step 2:** S'arrêter, montrer la démo à l'utilisatrice et attendre sa validation. Ensuite : relecture finale de branche sous plusieurs angles, une seule vague de corrections, puis la note des points différés.
