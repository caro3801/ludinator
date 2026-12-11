# Ludinator UX redesign — Crew plan 2 merged into local main; plan 3 « Mes créneaux » written, approved, waiting for go

**Date:** 2026-12-11
**Status:** IN PROGRESS (plan 2 done + merged; plan 3 ready, user said WAIT before starting it)
**Bead(s):** none (no `bd` in this repo)
**Epic:** UX redesign — phase 5 « Crew » (spec `docs/superpowers/specs/2026-12-10-ux-redesign-design-system-design.md`)
**Chain:** `standalone-2ef6b753` seq `1`
**Parent:** `none — first in chain`
**Prior chain:** none — first in chain (earlier context lives in auto-memory `ux-redesign-progress.md` and the deferred docs)

---

## Reference Documents

- `AGENTS.md` (= CLAUDE.md) — project rules: hexagonal, **CQRS + Event Sourcing mandatory**, strict TDD, never outside the design system, commands, Keycloak setup.
- `docs/superpowers/specs/2026-12-10-ux-redesign-design-system-design.md` — overall UX redesign spec (phase order: Mioum removal → design system → shell → Keycloak/roles → Crew → Fest).
- `docs/superpowers/specs/2026-12-11-crew-planning-design.md` — Crew design (Planning, présence, comptes, « Mes créneaux »). §5.4 was updated this session (festival-days-only invariant). On branch `crew-my-slots-plan` §5.7 also has the 4 new plan-3 decisions (not yet on main).
- `docs/superpowers/plans/2026-12-11-crew-accounts.md` — plan 1 (done, merged at 7fa4cfe).
- `docs/superpowers/plans/2026-12-11-crew-planning-admin.md` — plan 2 (done, merged at 9262987).
- `docs/superpowers/plans/2026-12-11-crew-my-slots.md` — plan 3, **only on branch `crew-my-slots-plan`** (commit 358aaed), worktree `.worktrees/crew-my-slots-plan`.
- `docs/design-system.md` — design system rules, components, guard tests.
- Deferred docs (all committed): `docs/superpowers/deferred/2026-12-11-{design-system,app-shell,keycloak-roles,crew-accounts,crew-planning-admin}-deferred.md`.
- `.superpowers/crew-planning-admin-ledger.md` (git-ignored copy) — the plan 2 SDD ledger with every ruling R1–R33, pre-flight table, review outcomes, post-demo decisions.
- Auto-memory: `/home/caroline/.claude/projects/-home-caroline-workspace-ludinator/memory/ux-redesign-progress.md` and `ux-redesign-working-rules.md`.

## The Goal

Modernise the UX/UI of Ludinator (festival app; modules Crew = volunteers & schedule, Fest = activities & entries) with an in-house design system, while staying strictly hexagonal + CQRS/ES with strict TDD. Phase 5 « Crew » is split into three plans: (1) Comptes — Keycloak accounts ↔ volunteers (done), (2) Planning admin — one Planning screen replacing the Bootstrap Crew tabs (done, merged this session), (3) « Mes créneaux » — the staff landing screen where a linked volunteer sees and manages their own slots on the festival day (written + approved, not started). The user wants regular demos and reviews, and nothing outside the design system. After Crew comes Fest.

## Where We Are

- **main = 9262987** « Merge branch 'crew-planning-admin': Crew planning admin (plan 2) ». Local only, **123 commits ahead of origin/main, never pushed**.
- Verified on merged main: `npm test` **1099 passed (108 files)**, `npm run test:server` **258 pass / 0 fail**, `npm run type-check` clean, `npm run build` OK (≈190 ms).
- Plan 2 (13 tasks) completed by a background SDD controller agent; demo shown to the user via a preview worktree; post-demo changes (festival days only, filled chips) added; then merged at the user's « fusionne plan 2 ».
- Branch `crew-planning-admin` and its worktree deleted after the merge; ledger copied to `.superpowers/crew-planning-admin-ledger.md`.
- Design-system fix 1 merged on main earlier: **segmented control radius + flat selection bar** (commit 9f249b0).
- Design-system fix 2 merged via plan 2: **pressed filter chips filled accent + check icon** (commit f80525e, merged in 56bb18d).
- Domain change merged via plan 2: **slots only on festival days** (a04e9a2 + fix 4b5e67b).
- Plan 3 « Mes créneaux » written and approved by the user (« yes »); lives on branch `crew-my-slots-plan` (358aaed, based on 7fa4cfe — **needs rebase onto main 9262987 before execution**).
- User's last instruction about plan 3: « avant d'enchainer attends » → do NOT start plan 3 until told.
- **Preview worktree still exists**: `.worktrees/preview`, detached at 80e4e5d (plan 2 + main merged locally, a throwaway merge commit), with its own `ludinator.db` copy. A dev server from it is **still running** (background task `brih3tenc`, ports 5173 Vite / 3000 Bun). It is now redundant with main; stop it and remove the worktree when convenient (`git worktree remove .worktrees/preview`; it has an untracked DB copy + backup → needs `--force` or move them; nothing of value is only there).
- **Keycloak** running in Docker on port 18080 (`docker compose -p ludinator`, container `ludinator-keycloak-1`), started from the main checkout this session; realm has `ludinator-admin` client (secret `ludinator-admin-dev-secret`). Docker access worked this session (it was denied once in an earlier session).
- **Data (main `ludinator.db`, git-ignored)**: edition days `2026-12-18`, `2026-12-19`, `2026-12-20` (vendredi, samedi, dimanche); posts crepe / buvette (+1 other, 3 posts); slots crepe samedi 09:00–12:00, crepe dimanche 10:00–12:00, buvette samedi 09:00–09:30; 6 volunteers; 1 assignment (volunteer dc7d7518… on crepe samedi 09:00–12:00). The old « Samedi » (capitalised) crepe slot 12:00–12:30 was removed via a `RemoveSlotFromPost` command.
- Backups made before the data change: `ludinator.db.bak-avant-jours` at repo root (untracked) and in `.worktrees/preview/`. Keep until the user says to delete.
- Untracked at root: `VIBE.md` (user's, never touch), `ludinator.db.bak-avant-jours`. User's `docker-compose.override.yml` (port 18080) is untracked/ignored — never touch.
- Deferred doc for plan 2 still lists « Filtres dans la vue Bénévoles » and « Puce À compléter pressée » under « À décider à la démo » — both were **decided/fixed** this session but the doc was **not updated** (small follow-up).
- Auto-memory `ux-redesign-progress.md` updated: plan 2 merged at 9262987, plan 3 waiting, post-demo decisions.
- Other worktree present but not ours: `/home/caroline/workspace/ludinator-worktrees/sso` (branch `sso`, locked) — leave alone.

## What We Tried (Chronological)

1. **Session start (after compaction)**: plan 1 « Comptes » had just been merged (ff to 7fa4cfe). Started plan 2 pre-flight in worktree `.worktrees/crew-planning-admin`.
2. **User asked « where are we? spawn a dev server »**: Keycloak was down (curl 000). Started `make dev` from main; user then said « (and the keycloak) ». Ran `KEYCLOAK_PORT=18080 docker compose -p ludinator up -d keycloak` — **worked** (container recreated, volume kept realm incl. `ludinator-admin`). Verified ready after ~21 s, service-account token 200.
3. **User: « launch plan 2 in background so we can discuss mes creneaux »**: dispatched one background general-purpose agent as SDD controller (brief: worktree, BASE 7fa4cfe, pre-flight facts, rules, stop at Task 13). It ran ~95 min, dispatched sonnet implementers + sonnet/opus reviewers per task, opus final review, one fix wave.
4. **Plan 3 brainstorm (in parallel)**: read spec §5.7. Asked about time limit on leaving/changing slots → user: « No limit … we trust people ». Asked online vs offline queue → user: « Online only ». Proposed 2 designer calls (undo re-takes with same checks; empty « Changer » message) → user « yes ».
5. **Plan 3 written** myself (writing-plans skill) after reading plan 2 fully and checking code facts: handler had no actor; `CurrentUser.volunteerId` never filled; `linkedVolunteerId` exists; `sendNow` rejects `offline`/`connection-lost`; no `.ds-card` in DS. Committed on `crew-my-slots-plan` (358aaed) with spec §5.7 additions.
6. **« spawn a server where i can see the changes »** (plan 2 at task 4/12): only DS catalogue visible. Created detached worktree `.worktrees/preview` at plan 2 HEAD (to avoid the agent's in-progress edits breaking the page), `cp -al` node_modules, copied main DB, stopped main dev server, started from preview. Later refreshed preview to efce723 (task 10), then 98e1266, then plan2+main merges.
7. **Mid-review warning**: Task 10 review found presence drafts leaking to the next volunteer (could save presence on the wrong person) — warned user not to rely on it in preview; fixed in 1d56933.
8. **User: « supprime de la bd les jours hors festival… assigne les 18 19 et 20 decembre »**: inspected projection via a Bun script → only off-festival day was a crepe slot with day « Samedi » (capital) 12:00–12:30, no assignment. Applied **as commands** through `CrewCommandHandler.execute` + `EventStore.append` (CQRS-respecting: RemoveSlotFromPost then SetEditionDays ['2026-12-18','2026-12-19','2026-12-20']) on the preview DB after stopping its server; backup first. Then « refait les changements sur main » → same on main DB; verified main's (pre-plan-2) projection ignores unknown `EditionDaysSet` (`default: return state`) so main didn't break before the merge.
9. **User: segmented control « le radius est nul »** (screenshot of theme switch Auto/Normal/Fort contraste): rendered with headless Chrome (`google-chrome --headless=new --screenshot`, zoom) → found 3 defects (end options used outer radius inside a 2 px border; selection bar was a bottom border bending with corners; separators mitred). First fix: inner radius `calc(var(--radius-md) - var(--border-width))` + inset box-shadow bar → bar touched bottom edge (white on white looked like a gap). Second: two stacked inset shadows → bar bent up at rounded corner. **Final**: flat bar as a background `linear-gradient` layer inset from edges + `@media (forced-colors: active)` real border fallback. TDD test in `DsSegmented.test.ts`. Branch `ds-segmented-radius` → ff-merged to main (9f249b0) at user's « oui ».
10. **Plan 2 finished** (agent report): 12 tasks + final review (1 Critical, 8 Important — all fixed) + deferred doc 14af690. Refreshed preview (plan 2 + main merged in detached HEAD), restarted server, gave demo scenario + 3 decisions.
11. **User: « il n'est pas possible qu'il y ait des jours hors festival a partir de maintennat »**: replaced deferred « jour hors festival » flag (R32) with a domain invariant. Wrote brief `festival-days-only-brief.md`; ran a **Workflow** (implement sonnet → review opus → fix sonnet → re-review sonnet). Review found 1 Important: SetEditionDays refused any uncovered slot → migration deadlock (existing data has slots but no days; Admin › Édition adds one date per command). Fixed: compare with previous `currentDates`, refuse only removing a previously covered day that still has slots; also normalise stored day (trim/lowercase) in the check.
12. **User: « 2 ok pour la vue benevoles »** → R31 accepted (Bénévoles view: search only).
13. **User: « c'est pas clair quand ce filtre est activé »** (« À compléter » chip): rendered states → pressed chip was a pale accent tint and the warning chip kept the ⚠ icon, so on/off looked alike. Mocked filled-accent proposal, implemented TDD on branch `chip-warning-pressed` (from plan 2 HEAD, to not collide with the running workflow), merged into plan 2 after the workflow finished.
14. **User: « avant d'enchainer attends »** → paused. Then **« fusionne plan 2 »** → merged `crew-planning-admin` into main (no-ff, 9262987), full verification, cleanup.

## Key Decisions

- **Plan 3: no time limit** for leaving/changing a slot (user: « No limit: it's a volunteer festival, and we trust people. This is the simplest. »). Rejected: lock 2 h before start (my recommendation), and « allowed but admin warned ».
- **Plan 3: online only** for « Je prends » / « Changer » / « Me retirer » / « Annuler » (via `ws.sendNow`, buttons disabled offline, notice « Hors ligne : reconnecte-toi pour modifier tes créneaux »). Rejected: queue + toast on later refusal. Own presence entry may still use the offline queue (`ws.send`) — my call, it is only an indication.
- **Plan 3 designer calls** (approved with the plan): undo after « Me retirer » = `TakeSlot` with the same checks (refusal → « Ce créneau est maintenant complet. »); « Changer » empty → « Aucun créneau à pourvoir sans chevauchement pour l'instant »; « Changer » filters by own presence, « Créneaux à pourvoir » does not; admin linked gets the tab but lands on Planning; DS has no card → plan 3 Task 5 adds `.ds-card` first.
- **Festival-days-only invariant** (user decision) — my supporting calls, stated to user: no days configured → slot creation refused (« Indique d'abord les jours du festival. ») with a notice + link in the post drawer; removing a day with slots refused (« Ce jour a encore N créneaux : supprime-les ou déplace-les d'abord. »); copy follows the rule; legacy replay lenient.
- **SetEditionDays deadlock fix**: refuse only days that were covered before and are no longer covered and still have slots (prevents blocking first-time configuration on legacy data).
- **Pressed chips filled accent + check for all chips** (not just the warning variant) — consistent with the selected segmented option; warning icon only while unpressed. Reused existing contrast pairs (on-accent/accent, focus/accent) so no new tokens. Rejected: filled dark amber for pressed warning (black focus ring vs #92400e ≈ 2.96:1 < 3:1).
- **Segmented bar as a background gradient layer** rather than border or inset box-shadow (border bends + mitres; box-shadow follows radius and bends) + forced-colors border fallback (backgrounds are replaced in forced colours).
- **Data fixes done via commands, never by editing SQLite rows** (CQRS/ES rule: events append-only); backups taken before.
- **Preview in a separate detached worktree** so the background agent's in-progress edits never break what the user looks at; DB copied so the user's main data stays untouched.
- **DS fixes on their own short-lived branches**, merged after user OK (segmented → main; chips → plan 2 branch since the component lives there).

## Evidence & Data

### Plan 2 task/commit table (from controller report + git)

| Task | Commits | Review |
|---|---|---|
| T1 design system: chip, disclosure, textarea | 7fa4cfe..095bdc4 | clean |
| T2 blocking overlap (current windows) | ..ee2df0e | clean |
| T3 presence | ..3627b08 | clean |
| T4 location + editable minimum | ..b3fb309 | 1 fix round (legacy events replay location `''`) |
| T5 edition days | ..b01b922 | clean |
| T6 planning read model | ..90d4505 | clean |
| T7 Planning screen, filters, posts view | ..343b54b | 1 fix round (empty msg when filters hide all posts) |
| T8 post drawer | ..4204f41 | 1 fix round (refusal announced, focus test) |
| T9 assign drawer | ..36278d8 | 1 fix round (reset search/disclosure per slot) |
| T10 volunteers view, drawer, presence, bulk add | ..1d56933 | 1 fix round (state leaking between volunteers) |
| T11 Déroulé, stats, Bootstrap removed | ..a69d556 | clean |
| T12 Admin › Édition | ..98e1266 | clean |
| Final review fix wave | 289bdb6, 8318743, 77f5315 | re-review clean |
| Deferred doc | 14af690 | — |
| Post-demo: festival days only | a04e9a2, 4b5e67b | opus review: 1 Important fixed, re-review clean |
| Post-demo: filled chips | f80525e (merge 56bb18d) | self-verified (TDD, renders) |
| Merge into main | 9262987 | full suites green |

### Plan 3 « Mes créneaux » task list (branch crew-my-slots-plan, 358aaed)
| # | Task | Key interfaces |
|---|---|---|
| 1 | Server: actor reaches handler | `Actor {id, role}`; `CommandDispatcher.handle(ws, cmd, clients, actor)`; `execute(action, payload, actor)` |
| 2 | TakeSlot / LeaveSlot + staff own presence | `SlotFullError` ('slot-full'), `ForbiddenError` ('forbidden'); `#ownVolunteerId(state, actor)`; PERMISSIONS admin+staff for TakeSlot/LeaveSlot/SetVolunteerPresence |
| 3 | MoveToSlot atomic | event `VolunteerMoved {volunteerId, fromSlotId, toSlotId, schedule}` |
| 4 | Read model `src/crew/application/mySlots/` | `myVolunteerId`, `mySlots(view, id, now)`, `relativeLabel` (« Dans 20 min », « Dans 2 h 15 », « En cours · jusqu'à 20:00 », « Demain 12:00 », « Dimanche 12:00 »), `openSlots`, `changeCandidates`, `mySlotsErrorMessage` |
| 5 | Screen display `<my-slots-screen>` + new `.ds-card` in DS | unlinked notice « Ton compte n'est pas encore relié à un bénévole », offline notice, 60 s ticker |
| 6 | Actions: ChangeSlotDrawer, OpenSlotsDrawer, Ma présence drawer | all via `send` (= sendNow); presence via `sendPresence` (= ws.send) |
| 7 | Wiring: `mine` « Mes créneaux » first in Crew segmented; staff lands there; admin linked sees it but lands on planning | sendNow vs send spies; queue stays empty |
| 8 | CHECKPOINT demo | 7-step scenario incl. cutting the Bun server for offline |

Plan 3 Review Focus: (1) two people take the last place → second gets slot-full; (2) « Changer » target fills meanwhile → MoveToSlot refused whole; (3) connection drops before ack → connection-lost, nothing queued; (4) account unlinked while open → forbidden + notice; (5) no festival days → no relative labels. Note (5) is now mostly moot: the festival-days-only invariant means slots cannot exist without days (legacy data aside).

### Plan 1 « Comptes » recap (merged at 7fa4cfe before this session's work)
- `KeycloakUserDirectory` (service account `ludinator-admin`, roles view-users / manage-users / view-realm), routes `GET /admin/accounts`, `POST /admin/accounts/{id}/staff` (401→403→503→502→404→405, `Cache-Control: no-store`), `HttpAccountsApi`, `<admin-accounts>`, `LinkAccount`/`UnlinkAccount`, « Compte en attente » in « Moi » on the no-role page (7fa4cfe). Deferred: `docs/superpowers/deferred/2026-12-11-crew-accounts-deferred.md`.

### Plan 2 controller pre-flight pairs (from ledger)
- T2/T6 `conflictsOf`; T3/T6/T10 Presence; T4/T8 location+min; T5/T7/T8/T12 editionDays; T1/T7–T10 chip/disclosure/textarea; T7–T11 `CrewPlanningScreen`; T11/T7 index.html; T2↔T8/T9 ConflictError message → name (R2).

### Final review findings (plan 2, before fix wave)
- Critical 1: slot input unvalidated (untrimmed/empty day, non-HH:MM times bypassed overlap) → validation in domain for NEW input (R33), replay lenient.
- Important: drawer heading overwritten by a detached drawer; pending deletions lost on page leave (→ `pagehide` send); read model ~cubic + triple render (≈1.2 s per pass at 315 slots → ≈7 ms); English/raw refusals (→ `refusals.ts`); presence payload not normalised; inert read-only post buttons; focus to `<body>` after slot delete; inert day chips in Bénévoles (→ R31); « jour hors festival » uncovered (→ R32, later replaced by invariant).

### Test count history
| Point | npm test | test:server |
|---|---|---|
| main after plan 1 (7fa4cfe) | 882 / 101 files | 212 / 0 fail |
| main after segmented fix (9f249b0) | 883 / 101 files | — |
| plan 2 end (agent) | 1076 / 108 files | 252 / 0 |
| preview plan2+main | 1077 | 252 / 0 |
| after festival-days impl (a04e9a2) | 1094 | 257 / 0 |
| after deadlock fix (4b5e67b) | 1097 | 258 / 0 |
| plan 2 + chips merge (56bb18d) | 1098 | 258 / 0 |
| **main after merge (9262987)** | **1099 / 108 files** | **258 / 0** |

### Plan 2 rulings (full text in `.superpowers/crew-planning-admin-ledger.md`)
| # | Ruling (short) |
|---|---|
| R1 | Deferred deletions sent when the toast closes for any reason ≠ « Annuler »; also on `pagehide` |
| R2 | `conflictingVolunteerId(message)` in `src/crew/domain/errors/ConflictError.ts` parses the ConflictError message → UI shows the name |
| R3/R25 | « Retirer » (unassign) sent immediately; « Annuler » → AssignVolunteer |
| R4 | `frenchDateLabel(isoDate, {year})` in `editionDays.ts` |
| R5 | index.html swapped in T7; Bootstrap removed in T11 |
| R6 | `AppShell.toast(options)` added; components take injectable `toast` |
| R7/R30 | `Schedule.getConflicts` deleted in T11 (replaced by `conflictsOf`) |
| R8 | T11 curl check replaced by build + pages tests |
| R10 | test fixture `src/crew/application/planning/fixtureA.ts` |
| R11 | `planning/format.ts`: `shortDayLabel`, `capitalize`, `formatHours` (6.5 → « 6 h 30 ») |
| R12 | filter scopes: posts/déroulé = days+todo+search; volunteers = search; todoCount = days |
| R13 | presence summary format « Sam, Dim 10–18 », « Tous les jours », « Absent·e » |
| R14 | picker precedence busy > unavailable > available |
| R15 | trailing newline / empty text not counted as « ligne vide » |
| R16 | errors under the field else toast; `forbidden` never shown twice |
| R17 | « Aucun créneau ne correspond aux filtres. » vs « Aucun poste pour l'instant. » |
| R18 | focus kept across re-renders by data key |
| R19 | pending deletions hidden locally via `withoutPending(view, pending)` |
| R20 | new post adopts the id that appears after CreatePost |
| R21/R22 | slot edit in place; refusals under « Jour » |
| R23/R24 | assign undo timing; header « Samedi · déjà là : Léa · il manque 2 » / « · complet »; auto-close only on incomplete→complete |
| R26/R27 | bulk add stops at first failure, « K sur N ajoutés »; « Coller une liste » inline panel |
| R28 | Déroulé heading « Samedi 4 juillet » when dated |
| R29 | stats tones success/warning |
| R31 | Bénévoles view: day chips + « À compléter » hidden (USER ACCEPTED) |
| R32 | « jour hors festival » flag → REPLACED by festival-days-only invariant (user decision) |
| R33 | validate new slot input in domain; replay lenient |

### Festival-days-only review (workflow wf_739082fa-fa6)
- Implementer (sonnet): DONE, a04e9a2; concerns: legacy uncovered slot blocked any SetEditionDays; no-days → « Modifier » hidden for legacy slots; « Copier » visible but server-refused.
- Reviewer (opus): specCompliant=false; Important: deadlock (scenario: slots on samedi+dimanche, editionDays [], adding 2027-07-03 refused, adding dimanche first refused too). Minors: raw `window.day` comparison (no trim/lower), multi-day removal reports weekday order not date order, removal error shown on « Ajouter un jour » field (+ aria-invalid on wrong input).
- Fix (sonnet): 4b5e67b — `SetEditionDays` takes `currentDates` (handler passes `state.editionDays`); trim/lowercase fixed. Parked: removal error placement, weekday order.
- Re-review: specCompliant=true, 4 new tests verified.

### Data operations (raw)
```
Preview & main DB before:  editionDays []  posts 3
  slot days: "samedi": 2, "Samedi": 1, "dimanche": 1
  crepe | 1d96c530-b73c-4f91-81fb-42a7a6c4d1f2 | {"day":"Samedi","startTime":"12:00","endTime":"12:30"}  (no assignment)
Commands applied (both DBs):
  ok RemoveSlotFromPost SlotRemovedFromPost
  ok SetEditionDays EditionDaysSet
After: editionDays [ "2026-12-18", "2026-12-19", "2026-12-20" ]
  crepe samedi 09:00–12:00 | crepe dimanche 10:00–12:00 | buvette samedi 09:00–09:30
```
Scripts used (in /tmp, may be gone): `/tmp/claude-1000/days.ts`, `slots.ts`, `slots-main.ts`, `apply.ts` — pattern: `new EventStore(path)`, `new CrewProjection(store).rebuild()`, `new CrewCommandHandler(projection).execute(action, payload)` then `store.append({...ev, id: crypto.randomUUID()})`. Run with `bun <script> <dbpath>` with the dev server stopped.

### Renders (headless Chrome, /tmp, may be gone)
- `/tmp/claude-1000/seg/before-{normal,contrast}.png`, `after-*.png` — segmented control.
- `/tmp/claude-1000/chip/normal.png`, `p-*.png` (mock), `f-{normal,contrast}.png` (final) — chips.
- Command: `google-chrome --headless=new --no-sandbox --disable-gpu --screenshot=X.png --window-size=W,H file:///…html` with `tokens.generated.css` + component CSS inlined, `zoom` for detail, `<html data-theme="contrast">` for the contrast theme (theme selectors are `:root[data-theme=…]`).

## Code Analysis

- **Command flow**: `ConnectionGateway.#command` → `canExecute(identity.role, module, action)` (default deny, `src/server/auth/domain/permissions.ts`) → `CommandDispatcher.handle(ws, command, clients)` → `handler.execute(action, payload)` → `store.append({...event, id: command.id})` → `projection.rebuild()` broadcast. **The handler does NOT receive the caller identity today** — plan 3 Task 1 adds `Actor {id, role}` through gateway → dispatcher → `execute(action, payload, actor)`.
- Gateway errors: `'unauthenticated'`, `'forbidden'` (string `error` in the ack). Dispatcher sends `{id, ok:false, error: err.message}`.
- `WsClient.sendNow(module, action, payload)` — rejects `Error('offline')` if not connected, `Error('connection-lost')` if the socket drops before ack; never queued. `ws.send` queues offline under `ludinator:queue:<sub>`. `onConnectionChange(({connected, queueLength}) => …)`.
- `linkedVolunteerId(links, accountId)` in `src/crew/domain/accounts/suggestVolunteer.ts`; `AccountLink {accountId, volunteerId}`; `Identity.id` = Keycloak `sub`.
- `Schedule`: `assign(volunteer, slot, windows)` (blocking overlap since T2), `getAssignmentsForSlot(slotId)`, `getAssignmentsForVolunteer(id)`, `removeAssignment(assignmentId)`. `VolunteerAssigned`/`VolunteerUnassigned` events carry the **whole schedule snapshot** (`payload: ScheduleJSON`), projection does `schedule = payload`.
- `ConflictError(volunteerId, window)` message: `Volunteer <id> already has a slot overlapping <day> <start>-<end>`; `conflictingVolunteerId` parses it (keep in sync).
- `src/crew/adapters/ui/planning/refusals.ts`: `refusalMessage(err): string | null` (null for `forbidden`, shell announces it), `rawRefusal(err)`; `MESSAGES` regex→French table (incl. `connection-lost` → « Connexion perdue, réessaie. ») and `FRENCH` pass-through list (incl. the 3 festival-days messages). **Plan 3's `mySlotsErrorMessage` should reuse/extend this** rather than duplicate.
- `presenceSummary(view, volunteerId)` is exported from `src/crew/application/planning/volunteersView.ts:30` (plan 3 Task 4 can import it directly).
- `AppShell`: single `ds-toaster`; `notify(message, action?)` and `toast(options: ToastOptions)` (R6). `DsToaster.show({message, actionLabel?, onAction?, onClose?, durationMs?})`; toast with action never times out (WCAG 2.2.1).
- Edition days domain: `src/crew/domain/edition/editionDays.ts` — `dayNameOf`, `festivalDays(editionDates, slotDays)`, `dateOfDay`, `frenchDateLabel`; `SetEditionDays` now takes `currentDates` + posts.
- CSS: `src/design-system/components/segmented.css` (inner radius calc, gradient bar, forced-colors border); `chip.css` (pressed = accent fill, declared after `--warning`); `PlanningFiltersBar.setChip(chip, pressed, text, idleIcon?)` — pressed always leads with `check`, `idleIcon` only when unpressed.

## Files Changed (this session, now on main)

### Source code (plan 2 — high level, by agent)
- `src/crew/domain/model/overlap.ts` — `findOverlap`, `conflictsOf`, `SlotWindows`.
- `src/crew/domain/model/Presence.ts`, `usecases/SetVolunteerPresence.ts` — per-day presence.
- `src/crew/domain/model/Post.ts` — `location`; `usecases/UpdatePostLocation.ts`, `UpdatePostMinVolunteers.ts`.
- `src/crew/domain/edition/editionDays.ts`, `usecases/SetEditionDays.ts` — festival days.
- `src/crew/application/planning/*` — CrewView, filters, postsView, volunteersView, deroule, picker, bulkAdd, format, stats, withoutPending, fixtureA.
- `src/crew/adapters/ui/planning/*` — CrewPlanningScreen, PlanningFiltersBar, PostsViewList, PostDrawer, slotForm, AssignDrawer, assignmentCommands, VolunteersViewList, VolunteerDrawer, PresenceEditor, BulkAddVolunteers, DerouleView, pendingDeletions, refusals, dom.
- `src/crew/adapters/ui/CrewStatsView.ts` rewritten; old Bootstrap Crew components deleted; `index.html` no Bootstrap.
- `src/admin/ui/AdminEdition.ts` (+ AdminPanel/admin.ts wiring) — Admin › Édition.
- `src/server/crew/CrewCommandHandler.ts`, `CrewProjection.ts`, `crewPayloads.ts`, `src/server/auth/domain/permissions.ts` — new commands/events.
- Festival-days-only: AddSlotToPost / UpdateSlotInPost / CopySlotsToPost / SetEditionDays use cases, handler passes `editionDays`, PostDrawer Jour always a select + empty-days notice, refusals FRENCH list.

### Design system (this session, by me)
- `src/design-system/components/segmented.css` — inner radius, gradient selection bar, forced-colors fallback.
- `src/design-system/components/chip.css` — pressed = filled accent; order after `--warning`.
- `src/design-system/catalogue/catalogue.ts` — pressed warning chip added to the « Puce de filtre » section.
- `src/crew/adapters/ui/planning/PlanningFiltersBar.ts` — `setChip` idleIcon semantics.
- `docs/design-system.md` — segmented « Forme » + bar; chip pressed description.

### Tests
- `src/design-system/components/DsSegmented.test.ts` — « css rounds the end options to the frame inner curve, with no bottom border to bend or miter ».
- `src/design-system/catalogue/catalogue.test.ts` — pressed warning chip has check, not warning; pressed rule fills accent.
- `src/crew/adapters/ui/planning/CrewPlanningScreen.test.ts` — « shows the check icon on À compléter when pressed, the warning icon when not ».

### Docs
- `docs/superpowers/specs/2026-12-11-crew-planning-design.md` §5.4 — festival-days invariant (on main); §5.7 four plan-3 decisions (on branch `crew-my-slots-plan` only).
- `docs/superpowers/plans/2026-12-11-crew-my-slots.md` — plan 3 (branch `crew-my-slots-plan`).
- `docs/superpowers/deferred/2026-12-11-crew-planning-admin-deferred.md` — plan 2 deferred points (« jour hors festival » marked resolved).

### Data (git-ignored)
- `ludinator.db` (main) — 2 events appended (SlotRemovedFromPost, EditionDaysSet).
- `ludinator.db.bak-avant-jours` (root + preview) — backups.
- `.superpowers/crew-planning-admin-ledger.md` — ledger copy.

## User Feedback & Preferences (REQUIRED — never omit)

- Standing rules (verbatim, earlier): « suit bien les principes d'archi deja present: tdd strict, clean archi hexa. arrete toi de temps en temps pour me montrer et fait des relectures regulieres. ne sort pas du design system . »
- NEVER push. Local commits/merges only when the user asks (« fusionne localement », « fusionne plan 2 », « oui »).
- « launch plan 2 in background so we can discuss mes creneaux » — likes parallel background execution while discussing design.
- « spawn a server where i can see the changes » / « je devrai voir des changment maintenant show me! et donne moi le progree sur le plan 2 » — wants to see progress live, with progress tables.
- « stop le server » — stop only on request; I stop only my own background tasks.
- « No limit: it's a volunteer festival, and we trust people. This is the simplest. » — prefers simple, trusting rules.
- « Online only » — screen must always tell the truth.
- « supprime de la bd les jours hors festival. pour ceux existant assigne les 18 19 et 20 decembre » then « refait les changemtns sur main » — wants data cleaned in both preview and main.
- « j'ai un pb sur le design system de ce composant: le radius est nul » — visual quality matters; verify visually (I used headless Chrome renders).
- « il n'est pas possible qu'il y ait des jours hors festival a partir de maintennat » — prefers hard invariants over warnings.
- « 2 ok pour la vue benevoles » — accepted search-only Bénévoles view.
- « c'est pas clair quand ce filtre est activé » — state must be obvious.
- « avant d'enchainer attends » — do not auto-start the next plan; wait.
- « fusionne plan 2 » — merge done.
- Language: user writes French (often terse, typos); replies in French when they write French. UI copy is French, tutoiement, inclusive « ·e » forms (« absent·e ce jour », « occupé·e : … »).
- Privacy: never send the user's email anywhere.

## Where We're Going

1. **Wait for the user's go** on plan 3 (explicit « attends »). Possibly they want to test main first.
2. Small cleanups when convenient (ask/announce): stop preview server task `brih3tenc`, remove `.worktrees/preview`; delete `ludinator.db.bak-avant-jours` backups only when the user says; update the plan 2 deferred doc (mark Bénévoles filters and pressed-chip items resolved).
3. Plan 3 execution when told: in `.worktrees/crew-my-slots-plan`, **rebase `crew-my-slots-plan` onto main 9262987** (only docs: the plan file + spec §5.7 edits; expect a small conflict in the spec, since main changed §5.4 — different section), `cp -al ../../node_modules node_modules`, then invoke `superpowers:subagent-driven-development`; stop at Task 8 CHECKPOINT for demo.
4. Before dispatching plan 3 Task 4, tell the implementer to reuse `refusals.ts` / `presenceSummary` (exported) and note plan 2 renames (see Risks).
5. After plan 3: Fest phase (spec order), and review deferred docs with the user.

## Risks & Blockers

- Plan 3 was written against plan 2's *plan*; merged code differs in places: refusals now go through `refusals.ts` (French mapping) — plan 3's `mySlotsErrorMessage` must align (« connection-lost » text differs: plan 3 wants « Connexion perdue : vérifie tes créneaux une fois reconnecté·e. », refusals.ts has « Connexion perdue, réessaie. »); festival-days-only invariant means plan 3 fixtures must configure edition days; `SetEditionDays` signature now has `currentDates`; `AppShell.toast` exists (R6).
- `crew-my-slots-plan` is based on 7fa4cfe → rebase needed; spec file touched on both sides.
- Preview server still bound to 5173/3000 → stop it before starting another dev server.
- Keycloak container depends on Docker; if down, `KEYCLOAK_PORT=18080 docker compose -p ludinator up -d keycloak` from repo root (realm already imported in the volume).
- Deferred UX items in plan 2 (presence editor double render losing half-typed time, Admin Édition quick double add overwrite) could surprise in demos.

## Open Questions

- When does the user want plan 3 started? (« attends »)
- Should the backups `ludinator.db.bak-avant-jours` and the preview worktree be deleted now?
- Statistiques ignore shared filters; post without slots shows « 0 / 0 créneaux complets » in warning — acceptable? (deferred doc)

## Quick Start for Next Session

```bash
# Reference docs
cat AGENTS.md
cat docs/superpowers/specs/2026-12-11-crew-planning-design.md
git -C .worktrees/crew-my-slots-plan show 358aaed --stat
cat .worktrees/crew-my-slots-plan/docs/superpowers/plans/2026-12-11-crew-my-slots.md

# Prior decisions
cat .superpowers/crew-planning-admin-ledger.md
cat docs/superpowers/deferred/2026-12-11-crew-planning-admin-deferred.md

# Key files to read first
src/server/ConnectionGateway.ts src/server/CommandDispatcher.ts src/server/crew/CrewCommandHandler.ts
src/crew/adapters/ui/planning/refusals.ts src/crew/adapters/ui/planning/CrewPlanningScreen.ts
src/client/WsClient.ts

# Verify current state
git log --oneline -3   # expect 9262987 on top
npm test && npm run test:server && npm run type-check && npm run build

# Next action
Wait for the user's go, then rebase crew-my-slots-plan onto main and run plan 3 subagent-driven (stop at Task 8 demo).
```

## Session Closed
**Closed at:** 2026-12-11T23:14:11+01:00
**Commit:** the `session: crew-plan2-merged-plan3-ready` commit that includes this note
**Session status:** Handed off to next session
