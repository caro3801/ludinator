# Crew — « Mes créneaux » (plan 3 sur 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Donner au staff (et à un admin relié) l'écran **« Mes créneaux »** : son prochain créneau en grand, la liste de ses créneaux, et trois actions immédiates sur ses propres créneaux (prendre, changer, se retirer), contrôlées par le serveur. Le staff peut aussi saisir **sa** présence.

**Architecture:**
- Le serveur apprend **qui** envoie la commande : la passerelle transmet l'acteur (`{ id, role }`) jusqu'au handler. Les commandes du staff ne portent pas de `volunteerId` : le handler le déduit du lien compte ↔ bénévole (`linkedVolunteerId`).
- Domaine d'abord, en TDD : cas d'usage `TakeSlot`, `LeaveSlot`, `MoveToSlot` (un seul événement atomique `VolunteerMoved`), chacun commande → événement → projection, tests d'abord.
- L'écran lit la projection à travers un **modèle de lecture pur** (`src/crew/application/mySlots/`), testé sans DOM, avec l'heure injectée. Les composants (`src/crew/adapters/ui/mySlots/`) affichent et envoient **uniquement par `ws.sendNow`** (jamais la file hors ligne).

**Tech Stack:** TypeScript, Web Components (light DOM), Vitest + jsdom (`npm test`), Bun (`npm run test:server`), design system maison (`src/design-system/`).

**Spec:** `docs/superpowers/specs/2026-12-11-crew-planning-design.md` : §5.1 (atterrissage du staff), §5.6 (compte non relié), §5.7, §5.9 (lignes `TakeSlot` / `LeaveSlot` / `MoveToSlot` / `SetVolunteerPresence` staff), §5.10, §5.11 point 3.

**Point de départ :** `main` après la fusion du **plan 2 (Planning admin)**. Ce plan réutilise :
- du plan 1 : `AccountLink`, `linkedVolunteerId(links, accountId)` (`src/crew/domain/accounts/suggestVolunteer.ts`), `accountLinks` dans la projection ;
- du plan 2 : `findOverlap` / `SlotWindows` (`src/crew/domain/model/overlap.ts`), `Presence` / `presenceOn` / `covers`, `SetVolunteerPresence`, `Post.location`, `festivalDays` / `dateOfDay` / `FestivalDay`, `CrewView` / `toCrewView`, le résumé de présence de `volunteersView`, `<crew-planning-screen>` et son `ds-segmented` « Crew », `<presence-editor>`, la puce `.ds-chip`, le toaster du shell tel que câblé par `crew.ts` ;
- de la phase 4 : `WsClient.sendNow` (rejette `offline` / `connection-lost`), `onConnectionChange`, `ds-drawer`, `ds-notice`, `ds-status`.

Si un nom diffère à la fusion, suivre le code fusionné et le noter dans le ledger (consulter aussi les « Ruling » du ledger du plan 2 et `docs/superpowers/deferred/2026-12-11-crew-planning-admin-deferred.md`).

## Global Constraints

- TDD strict, un commit par tâche ; `npm test` (jamais `npx vitest` nu), `npm run test:server`, `npm run type-check`, `npm run build` verts avant chaque commit.
- Architecture hexagonale ; **CQRS + Event Sourcing** : commande → événement → projection, tests d'abord ; les événements existants ne changent pas de forme ; les anciens journaux se rejouent.
- **Jamais hors du design system** : composants et jetons uniquement, aucun attribut `style`, aucune classe Bootstrap.
- Le serveur vérifie le rôle de chaque écriture, refus par défaut. `TakeSlot`, `LeaveSlot`, `MoveToSlot` et `SetVolunteerPresence` : **admin et staff** dans `PERMISSIONS`, puis le handler vérifie le **propriétaire**.
- Les commandes du staff ne portent **jamais** de `volunteerId` : le serveur le prend dans le lien du compte connecté. Compte sans lien → erreur `forbidden`.
- `TakeSlot` et `MoveToSlot` : le créneau cible doit être **sous le minimum** (`affectés < minVolunteers`), sinon erreur `slot-full`. Non-chevauchement vérifié avec les fenêtres **actuelles** (`findOverlap`). La présence n'est **jamais** vérifiée par le serveur.
- **Aucune limite de temps** : se retirer ou changer est permis à tout moment, même pendant le créneau.
- **En ligne seulement** : « Je prends », « Changer », « Me retirer » et « Annuler » partent par `ws.sendNow('crew', …)`, jamais par `ws.send`. Hors ligne, ces boutons sont désactivés (`disabled`) et l'écran affiche une `ds-notice` « Hors ligne : reconnecte-toi pour modifier tes créneaux ». La saisie de **sa présence** reste sur `ws.send` (file hors ligne permise : c'est une indication, sans contrôle de place).
- Heure « réelle » d'un créneau = date du jour de festival (`dateOfDay`) + heure, en **heure locale** du navigateur. Sans jour configuré : pas de « Dans… », pas de « En cours », pas de créneau estompé.
- Libellés français exacts tels que fixés dans les tâches ; tutoiement. Cibles tactiles ≥ 44 px ; WCAG 2.2 AA ; deux thèmes ; axe sans violation sur chaque nouvel écran.

## Review Focus

1. **Deux personnes prennent la dernière place en même temps.** La seconde reçoit `slot-full` ; rien n'est ajouté au journal ; son écran affiche « Ce créneau est maintenant complet. ». Tests : Task 2 (deuxième `TakeSlot` refusé), Task 6 (toast).
2. **Le créneau cible d'un « Changer » se remplit entre l'affichage et l'appui.** `MoveToSlot` est refusé en bloc : la personne reste sur son créneau d'origine, aucun état « nulle part ». Test : Task 3.
3. **La connexion tombe entre l'appui et l'accusé.** `sendNow` rejette `connection-lost` ; l'écran affiche « Connexion perdue : vérifie tes créneaux une fois reconnecté·e. » et rien n'entre dans la file hors ligne (`ludinator:queue:<sub>` inchangé). Tests : Task 6 (message), Task 7 (file vide).
4. **Le compte est délié pendant que l'écran est ouvert.** Le serveur refuse (`forbidden`) ; au prochain état reçu, l'écran remplace la liste par la notice « Ton compte n'est pas encore relié à un bénévole ». Tests : Task 2 (refus), Task 5 (notice après changement d'état).
5. **Aucun jour de festival configuré.** La liste s'affiche groupée par nom de jour, sans « Dans… » ni « En cours », rien n'est estompé, et la carte du haut montre le premier créneau sans libellé relatif. Tests : Task 4 (`mySlots`), Task 5 (rendu).

---

### Task 1: Serveur — l'acteur arrive jusqu'au handler

**Files:**
- Create: `src/server/auth/domain/Actor.ts`
- Modify: `src/server/ConnectionGateway.ts` (+ test), `src/server/CommandDispatcher.ts` (+ test), `src/server/crew/CrewCommandHandler.ts` (signature seulement), `src/server/fest/FestCommandHandler.ts` (signature seulement)

**Interfaces:**
- `interface Actor { id: string; role: Role }` (`id` = `sub` Keycloak, comme `Identity.id`).
- `CommandDispatcher.handle(ws, command, clients, actor: Actor)` ; `ModuleHandler.execute(action, payload, actor: Actor)`.
- `ConnectionGateway` passe `{ id: identity.id, role: identity.role }`.
- `CrewCommandHandler.execute(action, payload, actor: Actor)` et `FestCommandHandler.execute(…, actor)` : paramètre accepté, pas encore utilisé. Les appels de test existants passent un acteur admin de fixture.

- [ ] **Step 1: Tests**
  - Dispatcher : un handler espion reçoit l'acteur passé à `handle`.
  - Passerelle : une commande d'une connexion identifiée `sub: 'u-1'`, rôle `staff`, arrive au dispatcher avec `{ id: 'u-1', role: 'staff' }`.
  - Les suites serveur existantes restent vertes.
- [ ] **Step 2:** `npm run test:server` → FAIL. **Step 3:** Implémenter. **Step 4:** PASS, `npm run type-check` vert.
- [ ] **Step 5:** `git commit -m "feat(server): pass the command's actor to module handlers"`

### Task 2: Domaine — prendre et quitter un créneau, présence du staff

**Files:**
- Create: `src/crew/application/usecases/TakeSlot.ts`, `LeaveSlot.ts` (+ tests), `src/crew/domain/errors/SlotFullError.ts`, `src/crew/domain/errors/ForbiddenError.ts`
- Modify: `src/server/crew/CrewCommandHandler.ts` (+ test), `src/server/crew/crewPayloads.ts` (+ test), `src/server/auth/domain/permissions.ts` (+ test), test d'intégration crew (comme `CrewIntegration.test.ts`)

**Interfaces:**
- `SlotFullError` : `message === 'slot-full'`, `name === 'SlotFullError'`. `ForbiddenError` : `message === 'forbidden'`.
- `TakeSlot.execute({ volunteer, slot: { id, window }, post: { minVolunteers }, schedule, windows: SlotWindows, editionId }): VolunteerAssigned`
  - déjà sur ce créneau → `ValidationError('already assigned')` ;
  - `schedule.getAssignmentsForSlot(slot.id).length >= post.minVolunteers` → `SlotFullError` ;
  - chevauchement → `ConflictError` (via `Schedule.assign(volunteer, slot, windows)`).
- `LeaveSlot.execute({ volunteerId, slotId, schedule }): VolunteerUnassigned` : retire **l'affectation de ce bénévole** sur ce créneau ; pas d'affectation → `ValidationError('not assigned')`.
- Handler :
  - helper privé `#ownVolunteerId(state, actor): VolunteerId` = `linkedVolunteerId(state.accountLinks, actor.id)`, sinon `ForbiddenError` (vaut aussi pour un admin) ;
  - `TakeSlot { slotId }`, `LeaveSlot { slotId }` utilisent ce helper ; un `volunteerId` éventuel dans le payload est **ignoré** ;
  - `SetVolunteerPresence { volunteerId, day, presence }` : si `actor.role !== 'admin'` et `volunteerId !== #ownVolunteerId(...)` → `ForbiddenError`.
- `crewPayloads` : `TakeSlot` et `LeaveSlot` exigent `slotId` chaîne non vide.
- `PERMISSIONS.crew` : `TakeSlot`, `LeaveSlot`, `SetVolunteerPresence` = admin + staff.

- [ ] **Step 1: Tests**
  - `TakeSlot` : « Bar » min 2 avec Léa → Tom prend → `VolunteerAssigned` dont le planning contient Tom ;
  - « Bar » min 2 avec Léa et Inès → `SlotFullError` ;
  - Tom déjà sur Accueil samedi 18:00–22:00 prend Bar samedi 19:00–21:00 → `ConflictError` ;
  - `LeaveSlot` : Tom quitte Bar → plus d'affectation de Tom sur Bar, celle de Léa reste ; Tom absent du créneau → `ValidationError` ;
  - handler, compte `u-tom` relié à `tom` : `TakeSlot {slotId}` affecte **tom** ; le même avec `{slotId, volunteerId:'lea'}` affecte quand même **tom** ;
  - compte sans lien → erreur `forbidden`, aucun événement ajouté ;
  - intégration : deux `TakeSlot` successifs de deux comptes sur la dernière place → le premier `ok:true`, le second `ok:false` avec `error: 'slot-full'` et le journal ne contient qu'une affectation ;
  - `SetVolunteerPresence` par le staff pour son propre bénévole → accepté ; pour un autre → `forbidden` ; par un admin pour n'importe qui → accepté ;
  - `canExecute('staff','crew','TakeSlot') === true`, `canExecute('staff','crew','AssignVolunteer') === false`.
- [ ] **Step 2:** `npm test -- src/crew` et `npm run test:server` → FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(crew): staff can take and leave their own slots, and set their own presence"`

### Task 3: Domaine — changer de créneau d'un seul coup

**Files:**
- Create: `src/crew/application/usecases/MoveToSlot.ts` (+ test)
- Modify: `src/crew/domain/events.ts`, `src/server/crew/CrewCommandHandler.ts` (+ test), `src/server/crew/CrewProjection.ts` (+ test), `crewPayloads.ts`, `permissions.ts` (+ tests)

**Interfaces:**
- Événement `VolunteerMoved`, payload `{ volunteerId, fromSlotId, toSlotId, schedule: ScheduleJSON }` (instantané du planning après déplacement, comme `VolunteerAssigned` ; la projection fait `schedule = payload.schedule`).
- `MoveToSlot.execute({ volunteer, fromSlotId, toSlot: { id, window }, toPost: { minVolunteers }, schedule, windows, editionId }): VolunteerMoved`
  - pas sur `fromSlotId` → `ValidationError('not assigned')` ; `fromSlotId === toSlot.id` → `ValidationError` ;
  - cible pleine → `SlotFullError` ;
  - chevauchement avec ses **autres** créneaux (`findOverlap(..., ignoreSlotId = fromSlotId)`) → `ConflictError` ;
  - en cas d'erreur, le planning passé en entrée n'est pas modifié (travailler sur une copie).
- Handler : `MoveToSlot { fromSlotId, toSlotId }`, bénévole via `#ownVolunteerId`. `PERMISSIONS.crew.MoveToSlot` = admin + staff.

- [ ] **Step 1: Tests**
  - Tom sur Bar samedi 18:00–20:00 → Accueil samedi 19:00–21:00 (min 2, 1 affecté) → accepté (le chevauchement avec le créneau quitté ne compte pas) ; la projection montre Tom sur Accueil et plus sur Bar ;
  - cible pleine → `SlotFullError`, et après rejeu du journal Tom est **toujours** sur Bar ;
  - cible qui chevauche un troisième créneau de Tom → `ConflictError` ;
  - un journal contenant `VolunteerMoved` se rejoue ; un ancien journal sans cet événement aussi ;
  - compte sans lien → `forbidden`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(crew): atomic move to another slot for staff"`

### Task 4: Modèle de lecture « Mes créneaux »

**Files:**
- Create : sous `src/crew/application/mySlots/`, `mySlots.ts`, `relativeLabel.ts`, `openSlots.ts`, `mySlotsErrors.ts` et leurs tests.
- Modify (si nécessaire) : `src/crew/application/planning/volunteersView.ts` pour **exporter** le résumé de présence sans changer sa sortie.

**Interfaces:**
- Consomme : `CrewView`, `festivalDays`, `dateOfDay`, `findOverlap`, `presenceOn`, `covers`, `linkedVolunteerId`, le résumé de présence du plan 2.
- `myVolunteerId(view, accountId): VolunteerId | null`.
- `interface MySlotRow { slotId; postId; postName; location; day; startTime; endTime; colleagues: string[]; past: boolean }` (`colleagues` = autres affectés, triés par nom).
- `mySlots(view, volunteerId, now: Date): { next: { row: MySlotRow; label: string | null } | null; days: { day: string; date: string | null; rows: MySlotRow[] }[] }`
  - jours dans l'ordre de `festivalDays`, créneaux par heure de début ;
  - `past` = fin du créneau ≤ `now` (toujours `false` sans date) ;
  - `next` = le créneau en cours, sinon le premier à venir ; sans jour configuré, le premier de la liste avec `label: null` ; rien à venir → `null`.
- `relativeLabel(start: Date, end: Date, now: Date): string` :
  - `start ≤ now < end` → « En cours · jusqu'à 20:00 » ;
  - moins de 60 min → « Dans 20 min » (minutes arrondies au supérieur) ;
  - même jour → « Dans 2 h », ou « Dans 2 h 15 » s'il reste des minutes ;
  - lendemain → « Demain 12:00 » ; au-delà → « Dimanche 12:00 » (nom du jour avec majuscule).
- `openSlots(view, volunteerId): OpenSlot[]`, `OpenSlot = { slotId; postName; location; day; startTime; endTime; missing: number }` : créneaux sous le minimum, où il n'est pas, sans chevauchement avec ses créneaux ; triés par jour puis heure. La présence ne filtre pas.
- `changeCandidates(view, volunteerId, fromSlotId): OpenSlot[]` : comme `openSlots` en ignorant `fromSlotId` pour le chevauchement, **et** seulement si `covers(presenceOn(...), fenêtre)` ; ceux du même jour que `fromSlotId` d'abord.
- `mySlotsErrorMessage(error: unknown): string` :
  - `slot-full` → « Ce créneau est maintenant complet. »
  - conflit (le message de `ConflictError`, reconnu comme le fait le plan 2) → « Tu as déjà un créneau à ce moment-là. »
  - `forbidden` → « Ton compte n'est pas encore relié à un bénévole. »
  - `offline` → « Hors ligne : reconnecte-toi pour modifier tes créneaux. »
  - `connection-lost` → « Connexion perdue : vérifie tes créneaux une fois reconnecté·e. »
  - autre → « Le changement n'a pas pu être enregistré. »

- [ ] **Step 1: Tests** (les dates `now` sont construites en heure locale, `new Date('2026-07-04T17:40')`, pour ne pas dépendre du fuseau) :
  - jours 4 et 5 juillet 2026 ; Léa sur Accueil samedi 14:00–16:00, Bar samedi 18:00–20:00 (avec Tom et Inès), Bar dimanche 12:00–14:00 ; `now` = samedi 17:40 → `next` = Bar samedi, `label` « Dans 20 min », `colleagues ['Inès','Tom']`, Accueil `past: true` ;
  - `now` = samedi 18:30 → « En cours · jusqu'à 20:00 » ; `now` = samedi 15:45 → `next` = Accueil, « En cours · jusqu'à 16:00 » ;
  - `now` = samedi 21:00 → `next` = Bar dimanche, « Demain 12:00 » ; `now` = dimanche 15:00 → `next: null` ;
  - `relativeLabel` : 2 h 15 avant → « Dans 2 h 15 » ; 2 h avant → « Dans 2 h » ; vendredi 10:00 pour un créneau dimanche 12:00 → « Dimanche 12:00 » ;
  - créneau modifié par l'admin (fenêtre actuelle 19:00–21:00) → la ligne affiche 19:00–21:00 ;
  - **aucun jour configuré** : `days` groupés par nom de jour, `date: null`, aucun `past`, `next.label === null` ;
  - `openSlots` : un créneau plein et un créneau qui chevauche ceux de Léa sont exclus ; `missing` = 2 pour 1/3 ;
  - `changeCandidates` depuis Bar samedi : un créneau samedi passe avant un créneau dimanche ; un créneau hors de sa présence partielle est exclu ;
  - `mySlotsErrorMessage(new Error('slot-full'))` → « Ce créneau est maintenant complet. » ; une erreur inconnue → le message par défaut.
- [ ] **Step 2:** `npm test -- src/crew/application/mySlots` → FAIL. **Step 3:** Implémenter (fonctions pures). **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(crew): my slots read model (next slot, relative time, open slots)"`

### Task 5: Écran « Mes créneaux » — affichage

**Files:**
- Create: `src/crew/adapters/ui/mySlots/MySlotsScreen.ts` (+ test), `src/design-system/components/card.css` (+ test, catalogue, doc)

**Interfaces:**
- `<my-slots-screen>`, propriétés `view: CrewView`, `accountId: string`, `userName: string`, `online: boolean`, `now: () => Date` (par défaut `() => new Date()`), `send: (action: string, payload: unknown) => Promise<unknown>`, `notify: (message: string, action?: { label: string; run: () => void }) => void`.
- Rendu :
  - `h2` « Bonjour <prénom> » (premier mot de `userName`), meta `CURRENT_EDITION.label` ;
  - sans lien : `ds-notice--info` « Ton compte n'est pas encore relié à un bénévole », texte « Un·e responsable doit le relier depuis la page Admin. », et rien d'autre ;
  - hors ligne : `ds-notice--warning` « Hors ligne : reconnecte-toi pour modifier tes créneaux » au-dessus de la liste ;
  - **carte du prochain créneau** : le design system n'a pas de carte ; ajouter d'abord `.ds-card` au design system (surface, bordure, rayon et espacements en jetons ; test, section « Carte » du catalogue, `docs/design-system.md`). Contenu : libellé relatif en `h3` s'il existe (« Dans 20 min »), « Bar · 18:00–20:00 », le lieu s'il n'est pas vide, « Avec Inès, Tom » (ou « Seul·e sur ce créneau ») ; boutons « Changer » et « Me retirer » (Task 6) ; rien à venir → « Plus de créneau prévu » ;
  - **liste** : un `h3` par jour (« Samedi », suivi de « 4 juillet » si la date est connue), une ligne par créneau « Bar · 18:00–20:00 » et le lieu en meta ; les lignes `past` portent la classe d'estompage du design system (en ajouter une au DS si absente, avec test de contraste) et `aria-label` se terminant par « (passé) » ;
  - aucun créneau du tout → « Tu n'as pas encore de créneau. » ;
  - bouton « Créneaux à pourvoir (N) » et ligne « Ma présence » avec le résumé de présence et le bouton « Modifier » (Task 6).
- Le libellé relatif se met à jour toutes les 60 s (`setInterval` posé dans `connectedCallback`, retiré dans `disconnectedCallback`).

- [ ] **Step 1: Tests** (jsdom, fixture de la Task 4, `now` injecté) :
  - « Bonjour Léa », carte « Dans 20 min », « Bar · 18:00–20:00 », « Grande tente », « Avec Inès, Tom » ;
  - Accueil est estompé et son `aria-label` finit par « (passé) » ;
  - après 60 s simulées (`now` avancé à 18:05), la carte affiche « En cours · jusqu'à 20:00 » ;
  - un nouvel état sans le lien du compte → la notice « Ton compte n'est pas encore relié à un bénévole » remplace tout ;
  - `online = false` → notice hors ligne, et tous les boutons d'action sont `disabled` ;
  - sans jour configuré : pas de libellé relatif, rien d'estompé ;
  - « Créneaux à pourvoir (N) » affiche le bon N ;
  - axe ne relève aucune violation ; aucun attribut `style` ; le timer est retiré au détachement.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(crew): my slots screen (next slot, list, unlinked and offline notices)"`

### Task 6: Écran « Mes créneaux » — actions

**Files:**
- Create: `src/crew/adapters/ui/mySlots/ChangeSlotDrawer.ts`, `OpenSlotsDrawer.ts` (+ tests)
- Modify: `MySlotsScreen.ts` (+ test)

**Interfaces:**
- Toutes les actions passent par `send` (câblé sur `ws.sendNow` à la Task 7) ; toute erreur → `notify(mySlotsErrorMessage(err))`.
- **« Me retirer »** (carte et chaque ligne à venir, `aria-label` « Me retirer de Bar samedi 18:00–20:00 ») : envoie `LeaveSlot {slotId}` **tout de suite**, puis `notify('Tu as quitté Bar 18:00–20:00', { label: 'Annuler', run })` ; `run` envoie `TakeSlot {slotId}` (mêmes contrôles ; un refus `slot-full` affiche « Ce créneau est maintenant complet. »).
- **« Changer »** ouvre `<change-slot-drawer>` (`ds-drawer`, titre « Changer · Bar 18:00–20:00 ») avec `changeCandidates` : une ligne par créneau « samedi · Accueil 19:00–21:00 », meta « il manque 2 », bouton « Je prends celui-ci ». L'appui envoie `MoveToSlot {fromSlotId, toSlotId}`, ferme le panneau et affiche « Tu es maintenant sur Accueil 19:00–21:00 ». Liste vide → « Aucun créneau à pourvoir sans chevauchement pour l'instant ».
- **« Créneaux à pourvoir (N) »** ouvre `<open-slots-drawer>` (titre « Créneaux à pourvoir ») avec `openSlots`, groupés par jour ; bouton « Je prends » (`aria-label` « Je prends Accueil samedi 19:00–21:00 ») → `TakeSlot {slotId}`, toast « Tu es sur Accueil 19:00–21:00 ». Liste vide → « Tous les créneaux sont complets. ».
- **« Ma présence › Modifier »** ouvre un `ds-drawer` « Ma présence » contenant `<presence-editor>` (plan 2) pour son bénévole ; `onChange` envoie `SetVolunteerPresence {volunteerId, day, presence}` par le `sendPresence` reçu (propriété `sendPresence: (payload) => Promise<unknown>`, câblé sur `ws.send` à la Task 7).
- Pendant l'envoi d'une action, son bouton est `disabled` (pas de double appui).
- Hors ligne, les boutons « Changer », « Me retirer », « Je prends » et « Je prends celui-ci » sont `disabled` ; « Modifier » (présence) reste actif.

- [ ] **Step 1: Tests**
  - « Me retirer » envoie `LeaveSlot {slotId}` puis le toast avec « Annuler » ; « Annuler » envoie `TakeSlot {slotId}` ; si ce `TakeSlot` rejette `slot-full`, `notify` reçoit « Ce créneau est maintenant complet. » ;
  - « Changer » : la liste suit `changeCandidates` (samedi d'abord) ; l'appui envoie `MoveToSlot {fromSlotId, toSlotId}` et ferme le panneau ; liste vide → le message exact ;
  - « Je prends » envoie `TakeSlot {slotId}` ;
  - un rejet `connection-lost` → « Connexion perdue : vérifie tes créneaux une fois reconnecté·e. » ;
  - double clic rapide → un seul envoi ;
  - présence : passer dimanche à 10:00–18:00 appelle `sendPresence` avec `{volunteerId:'lea', day:'dimanche', presence:{kind:'range',from:'10:00',to:'18:00'}}` ;
  - axe ne relève aucune violation sur les deux panneaux ouverts.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(crew): take, change and leave my own slots"`

### Task 7: Câblage, atterrissage du staff et mode en ligne seulement

**Files:**
- Modify: `src/crew/crew.ts`, `src/crew/adapters/ui/planning/CrewPlanningScreen.ts` (+ tests)

**Interfaces:**
- Le `ds-segmented` « Crew » gagne en **première** position `mine` « Mes créneaux », affiché pour le staff (toujours) et pour un admin **relié** (`myVolunteerId(view, user.id) !== null`).
- Vue par défaut : staff → `mine` ; admin → `planning` (y compris un admin relié).
- `crew.ts` :
  - `myScreen.send = (action, payload) => ws.sendNow('crew', action, payload)` ;
  - `myScreen.sendPresence = payload => ws.send('crew', 'SetVolunteerPresence', payload)` ;
  - `ws.onConnectionChange(({ connected }) => myScreen.online = connected)`, et l'état initial suit la connexion courante ;
  - `accountId = app.user.id`, `userName = app.user.name` ; `notify` = le toaster du shell, comme pour le Planning.
- Le Planning reste en lecture seule pour le staff (plan 2, inchangé).

- [ ] **Step 1: Tests**
  - staff : `mine` est l'option sélectionnée au chargement et `<my-slots-screen>` est visible ;
  - admin non relié : pas d'option « Mes créneaux » ; admin relié : l'option existe mais `planning` reste sélectionné ;
  - « Me retirer » passe par `sendNow` et **jamais** par `send` (espion sur les deux) ; la file `ludinator:queue:<sub>` reste vide après une action faite hors ligne ;
  - une perte de connexion désactive les boutons d'action ; le retour de la connexion les réactive ;
  - axe ne relève aucune violation ; aucun attribut `style`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS, `npm run build` vert.
- [ ] **Step 5:** `git commit -m "feat(crew): staff land on my slots; slot actions are online only"`

### Task 8: CHECKPOINT — démo et relecture de branche

- [ ] **Step 1:** Keycloak (`KEYCLOAK_PORT=18080 docker compose -p ludinator up -d keycloak`) et `KEYCLOAK_ADMIN_CLIENT_SECRET=ludinator-admin-dev-secret KEYCLOAK_URL=http://localhost:18080 make dev`. Scénario :
  1. En admin : jours samedi 4 et dimanche 5 juillet 2026 ; « Bar » (min 2, lieu « Grande tente ») et « Accueil » (min 2) avec des créneaux samedi et dimanche ; relier le compte `staff` à un bénévole « Léa » et l'affecter à deux créneaux.
  2. Se connecter en `staff` : arrivée sur « Mes créneaux », carte du prochain créneau, collègues, lieu.
  3. « Me retirer » puis « Annuler » ; « Changer » vers un créneau d'Accueil ; « Créneaux à pourvoir » › « Je prends ».
  4. Remplir un créneau en admin dans un autre onglet, puis tenter de le prendre en staff : « Ce créneau est maintenant complet. ».
  5. Couper le serveur Bun : notice hors ligne et boutons désactivés ; relancer : tout revient.
  6. « Ma présence › Modifier » : dimanche 10:00–18:00 ; vérifier côté admin dans la vue Bénévoles.
  7. Délier le compte en admin : l'écran staff affiche « Ton compte n'est pas encore relié à un bénévole ».
- [ ] **Step 2:** S'arrêter, montrer la démo à l'utilisatrice et attendre sa validation. Ensuite : relecture finale de branche sous plusieurs angles, une seule vague de corrections, puis la note des points différés.
