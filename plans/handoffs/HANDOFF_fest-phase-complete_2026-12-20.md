# Ludinator UX redesign — Crew « Mes créneaux » and the whole Fest phase (3 plans) merged into local main; redesign spec order complete

**Date:** 2026-12-20
**Status:** COMPLETED (every phase of the UX redesign spec order is merged into local `main`; nothing pushed; no next phase planned yet)
**Bead(s):** none (`bd` is not installed in this repo)
**Epic:** UX redesign (spec `docs/superpowers/specs/2026-12-10-ux-redesign-design-system-design.md`) — phase 5 « Crew » (plan 3) and phase 6 « Fest » (plans 1–3)
**Chain:** `standalone-2ef6b753` seq `2`
**Parent:** `HANDOFF_crew-plan2-merged-plan3-ready_2026-12-11.md`
**Prior chain:** `HANDOFF_crew-plan2-merged-plan3-ready_2026-12-11.md` > this

---

## Stale References

- `clearModule` — not found in codebase (was in parent seq 1 via `ResetModule`); removed in 6a98f41, reset no longer deletes events.
- `src/crew/domain/edition/editionDays.ts` — not found; moved to `src/shared/edition/editionDays.ts` (01c87ec), with `dayOrder.ts` and `readEditionDays.ts` beside it.
- Background task `brih3tenc`, `.worktrees/preview`, `ludinator.db.bak-avant-jours` — gone (stopped/removed/deleted at the user's request).
- `Schedule.getConflicts`, Bootstrap Crew components — already gone at parent time; Bootstrap now gone everywhere.

## Since Last Handoff

- Parent said « wait for the user's go on plan 3 ». The user said « yup », plan 3 « Mes créneaux » was rebased, executed subagent-driven, demoed (« c'est bon go la suite »), final-reviewed and merged (`2e781b2`, 2026-12-13).
- Parent's cleanups all happened: preview worktree `.worktrees/preview` removed (`--force`), `ludinator.db.bak-avant-jours` deleted (user: « supprime les »), plan 2 deferred doc updated (Bénévoles filters + pressed chip marked resolved, commit `565f899`).
- Parent's risk « plan 3 written against plan 2's plan, refusals differ » materialised only mildly; the implementers followed merged code (ledger pre-flight tables).
- Parent's « after plan 3: Fest phase » happened in full: brainstorm → spec → 3 plans → 3 executions → 3 demos → 3 final reviews → 3 merges, plus one decisions branch between plan 1 and plan 2.
- A big architectural rule changed (user decision « A »): **module reset no longer deletes events**. Found during Fest brainstorm: `ResetModule` was doing `DELETE FROM events WHERE module = ?`, contradicting AGENTS.md. Now reset = event + rowid cutoff, projections replay only after the last reset.
- Another rule changed (user decision 2026-12-14): a **replayed command id is an idempotent success** `{ id, ok: true, duplicate: true }` instead of `ok:false` + raw SQLite UNIQUE error.
- Trajectory: the spec order (Mioum removal → design system → shell → Keycloak/roles → Crew → Fest) is finished. Bootstrap and Chart.js are gone from the whole project. `main` is **210 commits ahead of `origin/main`, never pushed**.

## Reference Documents

- `AGENTS.md` (= CLAUDE.md) — project rules. **Updated this session** (commits `bc053f8`, `a1108c4`, `3491d0a`): idempotent duplicate ack, admin-commands exception, irreversible commands via `sendNow` (incl. `fest/ErasePersonNames`), reset deletes no event, `person_names` exception, Bootstrap/Chart.js removed.
- `docs/superpowers/specs/2026-12-10-ux-redesign-design-system-design.md` — overall redesign spec (phase order).
- `docs/superpowers/specs/2026-12-11-crew-planning-design.md` — Crew spec (§5.7 « Mes créneaux » decisions merged with plan 3).
- `docs/superpowers/specs/2026-12-12-fest-design.md` — **Fest spec written this session** (commits `2d100ed`, `483de36`, `0869fdd`, later edits on the plan branches: inclusive texts, 12 h clamp, reset-check order).
- Plans (all executed, all on main): `docs/superpowers/plans/2026-12-11-crew-my-slots.md`, `2026-12-13-fest-programme.md` (12 tasks), `2026-12-13-fest-entries.md` (5 tasks), `2026-12-13-fest-attendance.md` (5 tasks).
- Deferred docs (9, all committed, ~197 bullet lines total): `docs/superpowers/deferred/2026-12-11-{app-shell,crew-accounts,crew-my-slots,crew-planning-admin,design-system,keycloak-roles}-deferred.md`, `2026-12-13-fest-{programme,entries,attendance}-deferred.md`.
- Ledgers (git-ignored copies, full rulings/pre-flight tables): `.superpowers/crew-my-slots-ledger.md`, `.superpowers/fest-programme-ledger.md`, `.superpowers/fest-entries-ledger.md`, `.superpowers/fest-attendance-ledger.md` (+ older `crew-planning-admin-ledger.md`, `keycloak-rulings-for-user.md`).
- Recon notes used for Fest plans: `.superpowers/fest-recon/{server,client,crew-patterns,shell-offline-admin}.md` (partly stale now).
- `docs/design-system.md` — DS rules; gained `.ds-card` (Crew plan 3), `.ds-figures` « Chiffres clés » (Fest plan 2), `<ds-bar-chart>`, `.ds-table`, `--color-series-1|2` (Fest plan 3), `DsToaster` `waitForAction` (Fest plan 2).
- Auto-memory: `/home/caroline/.claude/projects/-home-caroline-workspace-ludinator/memory/ux-redesign-progress.md` (updated through Fest plan 3 merge `5090b8f`), `ux-redesign-working-rules.md`.

## The Goal

Modernise Ludinator (volunteer festival app; module **Crew** = volunteers & schedule, module **Fest** = activities, registrations, entry counting, attendance) with an in-house design system, strictly hexagonal, **CQRS + Event Sourcing end to end**, strict TDD, regular demos and reviews, never outside the design system. This session finished the last two phases of the spec order: Crew plan 3 « Mes créneaux » (staff manage their own slots on the day) and the complete Fest module (programme with offline registrations + waitlist, a single shared offline entry counter, per-hour attendance with CSV export), and removed Bootstrap and Chart.js. The end state the user wants is an app usable at the festival desk: one phone on the counter, one on the programme, works offline, tells the truth, readable for screen-reader users.

## Where We Are

- **`main` = `5090b8f`** « Merge branch 'fest-attendance': Fest plan 3 « Fréquentation » ». Local only, **210 commits ahead of `origin/main`, never pushed**.
- Verified on merged main (2026-12-20): `npm test` **1462 passed (133 files)**, `npm run test:server` **359 pass / 0 fail**, `npm run type-check` clean, `npm run build` OK (~122–237 ms).
- Mainline merges this session (all `--no-ff`, local): `2e781b2` Crew plan 3, `848fad3` Fest plan 1, `de79234` Fest user decisions, `ea71b92` Fest plan 2, `5090b8f` Fest plan 3.
- Worktrees: only main + `/home/caroline/workspace/ludinator-worktrees/sso` (branch `sso`, **locked, not ours — leave alone**). All session worktrees/branches (`crew-my-slots-plan`, `fest-programme`, `fest-decisions`, `fest-entries`, `fest-attendance`) were removed/deleted after merge.
- Untracked at repo root: `VIBE.md` (user's file — never touch). `docker-compose.override.yml` (port 18080) is the user's — never touch.
- No dev server running; Keycloak container `ludinator-keycloak-1` **stopped** (`docker stop` at the end). Restart with `docker start ludinator-keycloak-1` (port 18080).
- Main `ludinator.db` (git-ignored) was **never modified by Fest demos** — each plan's demo ran on a copy in its worktree (deleted with the worktree). It still holds the Crew data from the parent handoff (edition days 2026-12-18/19/20, posts crepe/buvette/…, 6 volunteers).
- **Crew plan 3 « Mes créneaux » (merged `2e781b2`)**: `Actor {id, role}` passed gateway → dispatcher → `execute(action, payload, actor)`; `TakeSlot`/`LeaveSlot`/`MoveToSlot` (event `VolunteerMoved`) for staff on their own volunteer; staff can set own presence; read model `src/crew/application/mySlots/`; `<my-slots-screen>` + drawers; staff land on « Mes créneaux »; slot actions online only (`sendNow`); `WsClient.connected` getter; `src/crew/wireCrew.ts`; `.ds-card` in DS.
- **Fest plan 1 « Programme » (merged `848fad3`)**: shared moves to `src/shared/` (editionDays, dayOrder, normalizeName, ValidationError, `ui/dom`, `ui/guardedButton`, `ui/pendingDeletions` generic `PendingDeletions<Item>`); `EventStore.append(event, effects)` transactional with `person_names` registry; `resetModule` keeps events (rowid cutoff) + `replayModuleSinceLastReset`; Fest slots only on festival days shared with Crew; registrations without names in events; waitlist + automatic promotion (`promotedAt`); edit location/slots, remove slots, `ErasePersonNames`; `WsClient.pendingCommands()` + rejection carries `id`/`payload`; programme read model; `<fest-screen>` with per-device last view (`ludinator:fest:view`); inline registration, search, offline « à envoyer » rows; `ActivityDrawer`; admin « Effacer les noms des participant·es ».
- **Fest decisions (merged `de79234`)**: idempotent duplicate ack in `CommandDispatcher` (checks `has(id)` before handler and again before append); drawer warning splits waitlist; refused queued registration toast `registrationRefusalMessage`; inclusive texts in spec/plan; AGENTS.md paragraphs.
- **Fest plan 2 « Compteur d'entrées » (merged `ea71b92`)**: `Entry` model; `RecordEntry`/`CorrectEntry`/`DeleteEntry` → `EntryRecorded`/`EntryCorrected`/`EntryDeleted`; `EventStore.lastResetAt(module)`; `lastFestResetAt` port built by `CommandDispatcher`; sub-counters/families deleted (old events ignored on replay); `entriesView` with queued overlay; `<entry-counter>` with two `<ds-stepper>`, `.ds-figures`, « Dernières saisies »; `DsToaster` opt-in `waitForAction`; click-time rule (reset check on raw time, then clamp >5 min ahead / >12 h behind → server time).
- **Fest plan 3 « Fréquentation » (merged `5090b8f`)**: `--color-series-1|2` tokens + `<ds-bar-chart>` + `.ds-table`; `attendanceView`/`attendanceCsv` (BOM, `;`, CRLF, empty hours at 0, sorted date then hour, `frequentation-edition-2026.csv`); `<attendance-view>` with `FileDownloader` port (`BrowserFileDownloader`); legacy chart, `bucketBatches`, `wireLegacyAttendance`, chart.js, Bootstrap CSS/JS, `src/shared/escapeHtml.ts` deleted; `section-change` event removed.
- Deferred docs exist for every phase; nothing deferred blocks use at the festival (each was triaged by adversarial verification).
- Auto-memory `ux-redesign-progress.md` says: « Fest phase … complete; Next: nothing planned — ask the user (deferred docs to triage, push decision) ».

## What We Tried (Chronological)

### Early chunk — Crew plan 3 (2026-12-11 → 12-13)

1. **Session start**: read parent handoff; `bd` not installed; handoff claimed preview server + Keycloak running — **both were down** (curl 000); restarted on request.
2. **Plan 3 execution**: user « yup ». Rebased `crew-my-slots-plan` onto main, ran SDD via Workflow scripts (implement → review → fix loop ≤5 → scoped re-review), ledger `.superpowers/sdd/<plan>/progress.md`. Commits `1174844..c55910b` (8 tasks, focus fixes 4db0bf5, 9385fd8). Test counts after Task 7: 1191 / 279.
3. **Demo**: user asked « pk l'admin n'a pas ses creneaux ? » → explained admin was not linked to a volunteer; user: « non c'est bon en effet l'admin n'etait pas relié à un bénévole ». Validated: « c'est bon go la suite ».
4. **Final review** (4 lenses + adversarial verify + one fix wave): fixes `873eee2, eae1cd9, 1ff88ec, 6203877, e96856f, 6b23104`. Then the catalogue axe test was **flaky** (5 s default timeout, failed 2/4 runs under parallel load; 1.5 s alone, 1.4 s on main) → per-test `AXE_TIMEOUT_MS = 20_000` (`036cbb4`), 3/3 green after. Deferred doc `565f899`. Totals 1213 / 279.
5. **Merge**: user « fusionne localement dans main » → `2e781b2`; 1213 / 279, type-check, build OK; worktree + branch deleted; ledger copied.

### Middle chunk — Fest brainstorm, spec and plans (2026-12-12 → 12-13)

6. **Brainstorm** (superpowers:brainstorming). User answers, verbatim where available:
   - registrations offline? → « A » (offline with waitlist + automatic promotion);
   - waitlisted person notified how? → « il revient au stand demander » (no contact data, name only);
   - counter: « les 3 dernières saisies sont les 3 dernieres saisies à l'accueil on peut corriger le groupe de l'autre. le compteur marche hors ligne: les anciennes données disparaissent. la frequenation c'est important par heure ça peut nous aider à anticiper les besoins en volontaire et en crepes l'année prochaine »;
   - « ok pour C. piste hors sujet pour l'instance » (attendance: CSV now, in-app history later);
   - « a l'accueil 1 personne aura le compteur et l'autre le programme » → per-device last view;
   - approach « oui » (A);
   - « 1. Un nom = une place 2. le festival vient apres on garde l'ordre 3. les noms doivent pouvoir etre supprimés apres le festival. inscriptions ferment à la fin du créneau=> non on peut avoir des activités qui se decalent dans la realité c'est pas grave » → registrations never close at slot end; rank = arrival order; names erasable.
7. **Discovery**: `ResetModule` physically deleted events. Asked; user « A » → reset no longer deletes (spec §5.6 ter, commit `483de36`).
8. **Spec review questions**: « Identifiant d'inscription créé par le téléphone... => je comprend pas le fonctionnel » → explained client `registrationId` as dedupe/correlation, kept. « Il peut y avoir deux Noé... => c'st pas grave s'il y a 2 noé » → homonyms accepted with a warning. Spec approved with the Crew merge message.
9. **Plans**: plan 1 written and approved (« ok », subagent-driven); user mid-turn « et ce u'il y a un autre plan a preparer » → plans 2 and 3 written in parallel. « La marge pour une « heure dans le futur » est de 5 minutes. => dans quel cntexte? » → explained phone clock ahead; « oui ». Plan 3: « Le CSV indique aussi les heures ou il y a eu 0 entrées (plus facile a lire) » → `0869fdd`.

### Middle chunk — Fest plan 1 execution, review, decisions (2026-12-13 → 12-14)

10. **Plan 1 SDD** (12 tasks; worktree `.worktrees/fest-programme`): commits `01c87ec..06e0198`. Two Important task-review findings fixed (`843f51e` cancel registration not in given slot; `8816c8e` location kept while new activity created). ~50 minors deferred. Final: 1335 / 332.
11. **Demo**: dev server died twice from the 2 h background limit (`BASH_MAX_TIMEOUT_MS`); user wanted URLs again — restarted; Keycloak URL given (http://localhost:18080, console `/admin` admin/admin, realm ludinator). User: « non c'est bon je veux aller sur la suite des opérations ».
12. **Final review workflow** `wf_9cde687e-738`: 46 raw / 44 dedup / 39 confirmed / 5 refuted; 6 Important + 12 minor fixed in `3e12c43..08c00eb`; re-review clean; 1353 / 337. Important ones: queued deletion erasing later registrations (now carries `registrationIds`, server refuses if changed); search missing « à envoyer » names (dup logic removed); slot form rebuilt each broadcast; double-submit « Ajouter »; no SR status after « Valider ».
13. **Merge** `848fad3` (user « ok fusionne »), 1353 / 337.
14. **5 open decisions** presented; user: « 1 ok 2 ok 3 ok mais un peu long 4 ok 5 ok . ok pour les nouveaux textes » → branch `fest-decisions` via Workflow `wf_9318eeda-886` (implement → 2 reviewers → fix): `b1423a6, 443dcb5, d35fe05, bc053f8, 3626ad4, a1108c4`; 1362 / 341. Then the sticky section selector question → user « garde a pour l'instant » (`54942c0`). Merged `de79234`.

### Late chunk — Fest plans 2 and 3 (2026-12-14 → 12-20)

15. **Plan 2 SDD** Workflow `wf_93b4cd81-64f`: pre-flight recheck (28-row table) found plan drifts (clock port = existing ISO `now` + `lastFestResetAt` in ports object; `FestView.entries` moved to Task 2; `EntryJSON`→`EntryView`; `pages.test.ts` guard; refusal channel per action; one toast per burst). 4 tasks clean with 0 fix rounds; commits `b7ae136, 0326ff7, e61a078, d0bbe52`; 1386 / 357.
16. **Plan 2 demo** (new session day 2026-12-20, servers had died): restarted Keycloak (`docker start`), dev server; user « stop le serveur » at the offline step → killed **only Bun** (pid on :3000), Vite stayed; « relance » → `bun run src/server/server.js` alone; user: « ça fonctionne bien tu peux arreter les serveur ».
17. **Plan 2 final review** `wf_51a5b2d5-2d7`: 16 raw / 12 dedup / 11 confirmed minors / 1 refuted; 0 Important. Controller chose to fix 6 user-visible minors (`wf_07c34ff9-aeb`): `5343480, 431aa47, afa3038, 7007577`. **Re-review caught a regression**: `7007577` made *every* plain toast wait behind an open « Annuler » toast app-wide (e.g. Crew overlap refusal hidden). Fixed by making it opt-in `waitForAction` (`wf_e84ecb24-692`, `10aa941`) used only by late `RecordEntry` refusals; 1406 / 357.
18. **12 h rule**: proposed « heure de plus de 12 h dans le passé → heure du serveur »; user « oui » (also validated new button names). First implementation `d01065e` clamped **before** the reset check → reviewer found a rehearsal entry queued >12 h would be counted after a reset. Controller ruling (spec intent): reset check on raw phone time first, then clamp (`ac3bd24`, docs `4bee054`); 1412 / 359. Merged `ea71b92`.
19. **Plan 3 SDD** `wf_34b29f18-d1b`: pre-flight stopped on a **blocker** (festival days unknown → plan would mark every day « (hors festival) »). User « ok » to: no mark + date order. Resumed run; 4 tasks clean (T1 1 fix round, T3 2 fix rounds); commits `4bcc9c0, 5f5cbe3, cf09905, a102a87, f9824ae, 7dedadb, dbc6cf3`; 1462 / 359.
20. **Plan 3 demo**: user approved the 2 proposals (« ok poour les 2 propositions ») → `629271c` (drop `section-change`, TDD seen failing), `3491d0a` (AGENTS.md Bootstrap line). User: « c'est bon j'ai fait le tour pas debsoin de "hors festival" » (mark stays screen-reader only).
21. **Plan 3 final review** `wf_3bd09277-dfd`: 22 raw / 17 dedup / 16 confirmed minors / 1 refuted; 0 Important; no fix wave; deferred doc `afb9495`. User « oui » → merged `5090b8f`, 1462 / 359.

## Key Decisions

- **Reset keeps the journal** (user « A »): `resetModule` appends `ModuleResetInitiated` (module `admin`), projections use `replayModuleSinceLastReset` with a rowid cutoff; `clearModule` removed. Rejected: keep the physical delete.
- **Names outside the event log** in SQLite `person_names`, erasable (`fest/ErasePersonNames` → `PersonNamesErased`, `sendNow` only); Fest reset also wipes names; `PRAGMA secure_delete = ON`. Rejected: names in events (cannot be erased in an append-only log).
- **Offline registrations with waitlist & automatic promotion**, rank = server arrival order, never demote; registrations never close after slot end; homonyms allowed with warning; one name = one place; « Annuler » after unregistering = re-register with the same checks.
- **Idempotent duplicate ack** `{ id, ok: true, duplicate: true }` (user 2026-12-14). Exception documented: `admin` commands bypass `CommandDispatcher` and get their own event id → a repeated `admin/ResetModule` is not detected (acceptable: sendNow never replays).
- **Queued deletions carry `registrationIds`** seen by the admin; server refuses with « Les inscriptions ont changé entre-temps : rien n'a été supprimé. » if they differ (prevents irreversible name erasure from a stale replay). Old queued deletions without ids are refused (safe).
- **Counter**: one shared counter for the whole desk; the last 3 entries of the desk editable by anyone; works offline; old sub-counter data dropped; click time from the phone.
- **Click-time rule** (final, user + controller ruling): `recordedAt < lastFestResetAt` → refuse « Entry recorded before the last reset » (on the RAW phone time) — then `> now + 5 min` or `< now − 12 h` → `now`. Rejected: clamp-then-check (counted rehearsal entries after a reset). Consequence accepted: a 1970 time after a reset is refused; without any reset it is clamped.
- **Toaster**: default stays « new toast replaces current »; waiting behind an « Annuler » toast is opt-in `waitForAction: true`, used only for late async `RecordEntry` refusals. Rejected: global waiting (hid immediate feedback everywhere).
- **Attendance**: per local hour; CSV now (BOM, `;`, CRLF, empty hours at 0); in-app history later; festival days unknown → no « (hors festival) » mark; mark is screen-reader only (user: « pas de besoin de hors festival »); totals above bars; horizontal scroll on phones; queued entries not counted until on the server.
- **Fest section selector stays non-sticky** (user « garde a pour l'instant »); revisit if annoying at the festival (would need DS sticky variant + Fest and Crew).
- **Copy decisions**: inclusive forms kept (« Léa est déjà inscrit·e… », « Léa désinscrit·e »); refusal toast « {nom} non inscrit·e : {raison} » (shorter than my proposal, user « un peu long »); slot-edit warning « 3 inscrit·es, 2 en attente ne seront pas prévenu·es. »; SR texts « Léa ajouté·e », « Léa à envoyer », « N créneaux »; entry buttons « Modifier la saisie de 14:32 · 2 adultes, 1 enfant », steppers « Adultes (saisie de 14:32) ».
- **Crew plan 3**: no time limit to leave/change; online only for slot actions; admin linked sees « Mes créneaux » but lands on Planning.

## Evidence & Data

### Mainline commit/merge table (since parent `63c2a7c`)

| Commit | What |
|---|---|
| 2e781b2 | Merge `crew-my-slots-plan` (Crew plan 3), 19 non-merge commits `1174844..565f899` |
| 2d100ed | docs(fest): Fest design spec |
| 483de36 | docs(fest): reset no longer deletes events (user decision) |
| 3325eed | docs(fest): plan 1 |
| 2562125 | docs(fest): plan 2 |
| f9fc6ee | docs(fest): plan 3 |
| 0869fdd | docs(fest): CSV includes empty hours |
| 848fad3 | Merge `fest-programme` (Fest plan 1), 28 non-merge commits `01c87ec..1738846` |
| de79234 | Merge `fest-decisions`, 7 commits `b1423a6..54942c0` |
| ea71b92 | Merge `fest-entries` (Fest plan 2), commits `b7ae136..4bee054` |
| 5090b8f | Merge `fest-attendance` (Fest plan 3), commits `4bcc9c0..afb9495` |

### Test count history (this session)

| Point | npm test | test:server |
|---|---|---|
| main at parent (9262987) | 1099 / 108 files | 258 / 0 |
| Crew plan 3 after Task 7 | 1191 | 279 |
| Crew plan 3 after fix wave + axe timeout | 1213 | 279 |
| main after Crew merge (2e781b2) | 1213 | 279 |
| Fest plan 1 end (06e0198) | 1335 | 332 |
| Fest plan 1 after fix wave (08c00eb) | 1353 / 131 files | 337 |
| after decisions (de79234) | 1362 | 341 |
| Fest plan 2 end (d0bbe52) | 1386 / 132 files | 357 |
| plan 2 after minor fixes (afa3038) | 1401 | 357 |
| plan 2 after toaster scope fix (10aa941) | 1406 | 357 |
| plan 2 after 12 h rule (d01065e) | 1410 | 357 |
| plan 2 after reset-order fix (ac3bd24) | 1412 | 359 |
| Fest plan 3 end (dbc6cf3) | 1462 / 133 files | 359 |
| **main after Fest plan 3 merge (5090b8f)** | **1462 / 133 files** | **359 / 0** |

### Final review outcomes

| Branch | Workflow | Raw | Dedup | Confirmed | Refuted | Fixed Important | Fixed minor | Re-review |
|---|---|---|---|---|---|---|---|---|
| crew-my-slots-plan | (pre-compaction) | — | — | — | — | 2 | 11 | clean |
| fest-programme | wf_9cde687e-738 | 46 | 44 | 39 | 5 | 6 | 12 | clean |
| fest-decisions | wf_9318eeda-886 | 1 | 1 | 1 | 0 | 0 | 1 (AGENTS.md wording) | — |
| fest-entries | wf_51a5b2d5-2d7 + wf_07c34ff9-aeb + wf_e84ecb24-692 | 16 | 12 | 11 | 1 | 0 | 6 | 1 regression found & fixed (10aa941) |
| fest-entries 12 h | wf_90c4337c-314 + wf_0b96c18e-1b9 | — | — | 1 order bug | — | — | — | clean |
| fest-attendance | wf_3bd09277-dfd | 22 | 17 | 16 | 1 | 0 | 0 | — |

### SDD execution outcomes per task (Fest plans 2 and 3)

| Plan | Task | Fix rounds | Minors left |
|---|---|---|---|
| entries | T1 server entries | 0 | 3 |
| entries | T2 drop sub-counters | 0 | 2 |
| entries | T3 read model | 0 | 5 |
| entries | T4 `<entry-counter>` | 0 | 6 |
| attendance | T1 DS bar chart + table + tokens | 1 | 7 |
| attendance | T2 read model + CSV | 0 | 4 |
| attendance | T3 `<attendance-view>` | 2 | 7 |
| attendance | T4 remove chart.js/Bootstrap | 0 | 5 |

### Deferred doc sizes (bullet lines, `grep -c '^- '`)

| Doc | Bullets |
|---|---|
| 2026-12-11-app-shell-deferred.md | 21 |
| 2026-12-11-crew-accounts-deferred.md | 14 |
| 2026-12-11-crew-my-slots-deferred.md | 25 |
| 2026-12-11-crew-planning-admin-deferred.md | 29 |
| 2026-12-11-design-system-deferred.md | 23 |
| 2026-12-11-keycloak-roles-deferred.md | 23 |
| 2026-12-13-fest-programme-deferred.md | 29 |
| 2026-12-13-fest-entries-deferred.md | 17 |
| 2026-12-13-fest-attendance-deferred.md | 16 |
| **Total** | **197** |

### Workflow runs (journals under `/home/caroline/.claude/projects/-home-caroline-workspace-ludinator/2f841cf1-cb3a-4e37-965a-4f1d6c33c86e/subagents/workflows/<run>/journal.jsonl`)

| Run | Purpose | Agents | Duration |
|---|---|---|---|
| wf_021588ce-a71 | Fest plan 1 SDD (tasks 1–11) | — | — |
| wf_9cde687e-738 | Fest plan 1 final review | 69 | 38.6 min |
| wf_9318eeda-886 | 5 user decisions | 4 | 7.8 min |
| wf_93b4cd81-64f | Fest plan 2 SDD | 14 | 33.8 min |
| wf_51a5b2d5-2d7 | Fest plan 2 final review | 21 | 5.4 min |
| wf_07c34ff9-aeb | plan 2 minor fixes | 2 | 12.5 min |
| wf_e84ecb24-692 | toaster opt-in scope | 2 | 7.6 min |
| wf_90c4337c-314 | 12 h clamp | 2 | 3.0 min |
| wf_0b96c18e-1b9 | reset check before clamp | 2 | 2.7 min |
| wf_34b29f18-d1b | Fest plan 3 SDD (resumed after blocker) | 20 | 36.5 min |
| wf_3bd09277-dfd | Fest plan 3 final review | 22 | 4.4 min |

Reusable scripts (session dir `.../workflows/scripts/`): `fest-entries-sdd-wf_93b4cd81-64f.js`, `fest-attendance-sdd.js` (SDD controller pattern), `fest-programme-final-review-wf_9cde687e-738.js`, `fest-entries-final-review.js`, `fest-attendance-final-review.js` (final review pattern). They may be gone after the session; the pattern is described in Code Analysis.

### Plan 2 deferred items that were fixed by controller choice (user-visible minors)

| Finding | Commit | Result |
|---|---|---|
| edit row dropped when entry leaves latest 3 | afa3038 | edited entry kept as 4th row; « Cette saisie n'existe plus. » if gone |
| late refusal replaces undo toast & commits deletion | 7007577 → 10aa941 | opt-in `waitForAction` |
| ambiguous row button names | 431aa47 | « Modifier la saisie de 14:32 · 2 adultes, 1 enfant » |
| duplicate stepper names in edit row | 431aa47 | « Adultes (saisie de 14:32) » |
| overlay accepts 0/0 or 100 | 5343480 | `isValidEntryGroup` shared |
| bound duplicated | 5343480 | `MAX_ENTRY_COUNT` imported |

### Fest plan 1 fix wave (important findings)

| Finding | Commit |
|---|---|
| queued slot/activity deletion erases later registrations + names | 3e12c43 |
| search misses / hides « à envoyer » rows (2 findings) | fd3afec |
| slot form rebuilt on every broadcast | 664cbbe |
| « Ajouter » double submit offline | 5511cc8 |
| no SR status after « Valider » | 1b72233 |
| minors: limits editable without festival days | 843f69f |
| minors: replay in append order + secure_delete | 0c8efcc |
| minors: Nom bounded to 100, shared limits | d0e3417 |
| minors: people list closed stays closed | 4856163 |
| minors: drawer heading keeps name | cc79d47 |
| minors: legacy counter toast path | 66d2c08 |
| minors: axe 20 s, pinned clock, ack-then-state test | 08c00eb |

### CSV format (plan 3, verified)

```
﻿date;heure;adultes;enfants;total\r\n
2026-07-02;14:00;2;1;3\r\n      (rows AAAA-MM-JJ;HH:00;a;c;t, empty hours at 0, sorted by date then hour)
file name: frequentation-edition-2026.csv   type: text/csv;charset=utf-8
```

### Series colours (plan 3)

| Theme | series-1 | series-2 | Checks |
|---|---|---|---|
| normal | #3730a3 | #d9480f | ≥3:1 vs surface and bg; series-vs-series ≥1.5:1 |
| contrast | #1b1399 | #b45309 | same |

### Click-time rule (final, `src/fest/application/usecases/RecordEntry.ts`)

```ts
export const MAX_CLOCK_AHEAD_MS = 5 * 60_000
export const MAX_CLOCK_BEHIND_MS = 12 * 60 * 60_000
// line 29: reset check on RAW time first
if (lastResetAt !== null && recordedAt < lastResetAt) throw new ValidationError('Entry recorded before the last reset')
// line 30: then clamp both ways to now
const clockIsWrong = recordedAt > now + MAX_CLOCK_AHEAD_MS || recordedAt < now - MAX_CLOCK_BEHIND_MS
```
Tests: +5 min and −12 h exactly kept; ±1 ms beyond clamped; 20 h-old rehearsal after a 10 h-old reset refused; 0 after reset refused; 0 without reset → now; reset 30 h ago + click 20 h ago → now. Server-level tests in `src/server/fest/FestIntegration.test.ts`.

### Fest plan 1 task list (12 tasks, `docs/superpowers/plans/2026-12-13-fest-programme.md`)

| # | Task | Commit(s) | Review |
|---|---|---|---|
| 1 | Shared moves (editionDays, dayOrder, normalizeName, ValidationError, dom, guardedButton, generic PendingDeletions, readEditionDays) | 01c87ec | clean |
| 2 | EventStore: person_names, `append(event, effects)` transactional, `resetModule` without delete, `replayModuleSinceLastReset`, `clearModule` removed | 6a98f41 | clean |
| 3 | Festival-day ports Crew↔Fest; Fest TimeWindow normalisation | c9c2401 | clean |
| 4 | Registrations without names, waitlist, promotion | c8b3cbe + fix 843f51e | 1 Important (cancel of a registration not in the given slot) |
| 5 | UpdateActivityLocation, UpdateSlotInActivity, RemoveSlotFromActivity, ErasePersonNames | 9fcd4c0 | clean |
| 6 | `WsClient.pendingCommands()` + rejection `id`/`payload` | 0dabc3e | clean |
| 7 | Programme read model | 8619f23 | clean |
| 8 | FestScreen, view store, legacy panes, fest.html rewrite | 618adf5 | clean |
| 9 | Programme UI (inline register, search, offline rows) | 175738d | clean |
| 10 | ActivityDrawer | b362b74 + fix 8816c8e | 1 Important (location lost while new activity created) |
| 11 | Admin erase names | 06e0198 | clean |
| 12 | CHECKPOINT demo | — | validated (user « je veux aller sur la suite ») |

### Ledger rulings (full text in the `.superpowers/*-ledger.md` copies)

| Plan | Ruling |
|---|---|
| Crew plan 3 P1 | `mySlotsErrorMessage` separate from `refusals.ts`; « Connexion perdue, réessaie. » stays for Planning (sendNow context differs) |
| Crew plan 3 P2 | every slot fixture configures edition days first (festival-days-only invariant) |
| Crew plan 3 P3 | `TakeSlot` with null schedule creates an empty schedule; Leave/Move with null → ValidationError |
| Crew plan 3 P4 | shared fixture `src/crew/application/mySlots/fixtureMySlots.ts` (Bar « Grande tente », Léa linked to `u-lea`) |
| Crew plan 3 P5 | `WsClient.connected` getter (read-only) so the screen starts from the current connection |
| Crew plan 3 P6 | « Mes créneaux » = third section `mine` of the Crew segmented (first), hosted by `<crew-planning-screen>` |
| Crew plan 3 final | catalogue axe timeout raised per test (20 s) rather than reducing axe cost |
| Fest plan 1 Q1 | waitlist rank in toasts uses French ordinals « (1re) », « (2e) » |
| Fest plan 1 Q2 | if ValidationError unification broke an instanceof distinction, keep separate classes (it didn't) |
| Fest plan 2 #12 | no separate clock port: keep handler's ISO `now`, add `lastFestResetAt` to the ports object |
| Fest plan 2 #5 | `FestView.entries` moved to Task 2 (wireFest needed it for the legacy chart) |
| Fest plan 2 #7 | entry refusal rules placed before the generic ` not found` rule in `festRefusals.ts` |
| Fest plan 2 #8 | one toast channel per refusal: RecordEntry via `onCommandRejected`, CorrectEntry via promise, DeleteEntry via PendingDeletions |
| Fest plan 2 #25 | burst of identical refusals → one toast (dedupe set) |
| Fest plan 2 #27 | brief totals dip between ack and state accepted (no double count) |
| Fest plan 3 #8 | literal `grep "chart.js\|bootstrap" src` replaced by guard tests (`shell/bootstrap.ts` is the startup module) |
| Fest plan 3 #18 | DS had no table → `.ds-table` brick added in Task 1 |
| Fest plan 3 #22 | `FileDownloader` port + `BrowserFileDownloader` (no download code existed) |
| Fest plan 3 #24 | CSV strictly chronological; chips festival days first then other dates |
| Fest plan 3 #28 | (user) festival days unknown → no « (hors festival) » mark |

### Fest plan 2 pre-flight highlights (28 rows; drifts between plan and merged code)

| Plan said | Code had | Ruling |
|---|---|---|
| `wireLegacyEntries` → `wireLegacyAttendance({ chart })` | `src/fest/wireLegacyEntries.ts`; `pages.test.ts:76-77` asserted it imports `CURRENT_EDITION` | renamed file, guard rewritten |
| `EntryJSON` | no such type | `EntryView` from `FestView.ts` |
| `festRefusals.test.ts`, `FestView.test.ts` | did not exist (tested in `programmeView.test.ts`) | created for new cases |
| `EventStore.lastResetAt` | absent; resets are `module='admin'`, `type='ModuleResetInitiated'`, `payload.module` | added, `MAX(rowid)` reset row's `occurred_at` |
| 3rd `clock` port | ctor `(projection, crew: { editionDays() }, now: () => string)` | kept single ISO clock |
| `FEST_ACTIONS` not mentioned | `permissions.test.ts:59-64` requires switch cases == FEST_ACTIONS == PERMISSIONS.fest | 3 actions added, 5 removed |
| `.ds-figures` if absent | absent; largest font token `--font-size-2xl` (28 px) | created, no new token |
| AppShell.test example | `:291`, `:303` sent `AddSubCounter` | → `RecordEntry` |
| Toaster | `show` replaces current toast | dedupe in wireFest; later opt-in `waitForAction` |

### Fest plan 3 pre-flight highlights (29 rows)

| Plan said | Code had | Ruling |
|---|---|---|
| Bootstrap `<link>` in fest.html | only `fest.html:8` (CDN CSS); no Bootstrap JS; `pages.test.ts:114` asserted it was KEPT | flipped guard, link removed, design-system.html added to checked pages |
| `chart.js` | `package.json ^4.5.1`, mocked in 2 tests | `npm uninstall chart.js` |
| `src/shared/escapeHtml.ts` « if unused » | already unused | deleted |
| `CURRENT_EDITION` | `src/shared/edition.ts` `{ id: 'edition-2026', label: 'Édition 2026' }` | CSV name `frequentation-edition-2026.csv` |
| `today()` on view | `FestScreen.now: () => Date` injectable | `attendance.today = () => localIso(this.now())` |
| tokens | `ColorToken` union, `contrastPairs` `min: 4.5 \| 3` only | series pairs vs `color-bg` and `color-surface`; series-vs-series 1.5:1 in its own test |
| table | no table brick anywhere | `.ds-table` added |
| download | no Blob/createObjectURL usage | port + adapter |

### Deferred items already STALE (fixed later this session — mark them in the triage)

| Deferred doc item | Fixed by |
|---|---|
| crew-accounts: « Rejouer une commande déjà stockée renvoie une erreur » (UNIQUE constraint, grantStaff false failure) | b1423a6 idempotent duplicate ack |
| keycloak-roles: « `ResetModule` supprime des événements (`clearModule`) » | 6a98f41 reset keeps the journal |
| keycloak-roles: « Actions admin non validées au runtime … Fest … SubCounter » | sub-counter actions deleted (0326ff7); Fest admin actions now have payload checks in `festPayloads.ts` — verify the remaining Crew ones |
| fest-programme: AGENTS.md names exception; replayed-command false refusal; texts; selector | de79234 « Tranché le 2026-12-14 » section |
| fest-entries: very old click time | d01065e + ac3bd24 |

### Deferred items most relevant before a real festival (from reading the docs; candidates for the triage)

- **Deployment** (app-shell): « Réinitialiser Crew et Fest depuis `/admin.html` : tant que ce n'est pas fait, le planning et le journal d'entrées existants gardent `edition-2024` ». Check what the real production DB holds before the festival.
- **Security** (keycloak-roles): no CSP; offline queues of other accounts never cleaned on a shared device (`ludinator:queue:<sub>`); no early token refresh (badge flickers offline every 5 min token expiry); double ack possible if `snapshots()`/rebuild throws after a positive ack.
- **Security doc** (crew-accounts): broad `manage-users` right of the service account; impersonation by name at linking; server uses public `KEYCLOAK_URL`; roles via groups/composites show the account « en attente ».
- **Bugs** (crew-accounts): `CreateVolunteer` homonym check never fires (`v?.name?.value` on plain `{id,name}` objects); no max length on volunteer names (5000-char `accountName` accepted).
- **Client** (fest-entries): pre-existing `WsClient` bug — a replay interrupted by a connection drop rejects the caller with « Action impossible. » although the command stays queued and is applied later (also hits CancelRegistration, UpdateRegistration).
- **Fest UX** (fest-programme): offline « Désinscrire »/« Corriger » shows no « à envoyer » state, second tap later gives « Cet élément n'existe plus. »; new-activity drawer adopts its activity by name (race with another admin).
- **DS** (design-system): `ds-drawer` loses modality if host content is replaced while open (use `drawer.body`); contrast-theme accent `#4a40e0` accepted for now.
- **Cleanup** (fest-attendance): `.ds-clear-bottom-nav` + `!important` only existed for Bootstrap `.bottom-0` → dead now.
- **Perf** (fest-entries): projection rebuild O(n²) in entries (sorted insert) — a busy festival day may have hundreds/thousands of entries; measure.

### Crew plan 3 « Mes créneaux » details (merged 2e781b2)

| Task | Commit | Content |
|---|---|---|
| 1 | c3cfe41 | `Actor {id, role}` gateway → dispatcher → handlers |
| 2 | 589298f | TakeSlot/LeaveSlot (`SlotFullError` 'slot-full', `ForbiddenError` 'forbidden'), staff own presence |
| 3 | 0141364 | MoveToSlot atomic, event `VolunteerMoved {volunteerId, fromSlotId, toSlotId, schedule}` |
| 4 | 4ce76ec | read model: `myVolunteerId`, `mySlots`, `relativeLabel` (« Dans 20 min », « En cours · jusqu'à 20:00 », « Demain 12:00 »), `openSlots`, `changeCandidates`, `mySlotsErrorMessage` |
| 5 | 2b63e74 + 4db0bf5 | `<my-slots-screen>`, `.ds-card`, unlinked notice « Ton compte n'est pas encore relié à un bénévole », offline notice, 60 s ticker |
| 6 | 1b70460 + 9385fd8 | ChangeSlotDrawer, OpenSlotsDrawer, « Ma présence » drawer |
| 7 | c55910b | wiring: `mine` first in Crew segmented; staff land there; `WsClient.connected`; `src/crew/wireCrew.ts` |
| final | 873eee2, eae1cd9, 1ff88ec, 6203877, e96856f, 6b23104, 036cbb4, 565f899 | presence kept until projected; focus; notices named; staff land before first state; shared lookups; axe 20 s; deferred doc |

Changed behaviour to know (crew-my-slots deferred doc): unavailable action buttons are `aria-disabled="true"` and ignore clicks instead of `disabled` (same pattern as `AdminAccounts`, now `guardedButton`).

### Fest spec essentials (`docs/superpowers/specs/2026-12-12-fest-design.md`)

- §2 anti-goals (failure even if « it works »): an entry lost or blocked by bad network; a screen showing « inscrit·e » to someone actually waitlisted; a write bypassing the event log; a screen outside the DS; participant names (often children) impossible to erase after the festival.
- §2 non-goals: multi-edition history in-app (later; the log keeps everything); crossing attendance with Crew volunteers; contacting people (no contact data); group registration « Martin × 3 »; migrating old sub-counter/family data.
- §5.7 commands: CreateActivity, UpdateActivityName, UpdateActivityLocation, DeleteActivity, AddSlotToActivity, UpdateSlotInActivity, RemoveSlotFromActivity (admin); RegisterToActivity, CancelRegistration, UpdateRegistration (admin, staff); ErasePersonNames (admin, `PersonNamesErased`); RecordEntry, CorrectEntry, DeleteEntry (admin, staff). Sub-counter commands removed (default deny).
- §5.6 ter reset without deletion; §5.6 bis names erasure; §5.8 plan order (programme → entries → attendance); §8 designer choices to verify (incl. CSV zeros, 5-min margin, 12 h margin added later).

### Plan 2 interpretations shown at the demo (ledger `## Completion`, all accepted)

| # | Interpretation |
|---|---|
| 1 | replayed RecordEntry → idempotent success; a different command id with a known `entryId` → « Entry already exists », no toast |
| 2 | clock ahead >5 min → server time; exactly +5 min kept; reset check (later moved before the clamp); « reset well before the doors open » |
| 3 | queued entry shows phone time; may move in « Dernières saisies » after clamp |
| 4 | old sub-counter commands in a queue → `forbidden` → « Action refusée : vous n'avez pas les droits nécessaires. » once (misleading, nothing recorded) |
| 5 | one toast for a burst of identical refusals |
| 6 | Correct/Delete refusals toasted only by the page that sent them |
| 7 | totals dip briefly between ack and state |
| 8 | « à envoyer » marks only queued NEW entries |
| 9 | focus: after « Valider » → « Augmenter Adultes »; « Modifier » → row stepper; « Supprimer » → first list button |
| 10 | edit-row stepper labels (later made unique, 431aa47) |
| 11 | group of 0 → « Ajoute au moins une personne. » in a polite live region + aria-disabled button |
| 12 | `.ds-figures` uses `--font-size-2xl` |
| 13 | malformed state entries → numbers filled with 0; legacy chart gets `{ allBatches: [] }` |

### Plan 3 interpretations shown at the demo (all accepted)

| # | Interpretation |
|---|---|
| 1 | each bar shows its total above it, incl. « 0 » (not asked by the plan) |
| 2 | chart keeps natural size in a keyboard-reachable horizontal scroll wrapper on phones |
| 3 | summary « {jour} : pic de N entrées à 14 h »; « 1 entrée »; tie → first hour; all zeros → « aucune entrée » |
| 4 | series colours (table above) |
| 5 | hours « 14 h–15 h » table, « 14 h » bars, `HH:00` CSV, « 23 h–00 h » last |
| 6 | chips: festival days first, then other dates; CSV strictly chronological |
| 7 | « (hors festival) » visually hidden (user: keep) |
| 8 | default day: today if it has entries, else last festival day with entries, else first date; manual pick kept; auto day recomputed when festival days arrive (f9824ae) but not on unrelated Crew updates (7dedadb) |
| 9 | empty: « Aucune entrée pour l'instant. », CSV button aria-disabled; focus falls to page if entries vanish (deferred) |
| 10 | CSV button in a plain paragraph after chart and table (no action-row class outside cards) |
| 11 | only projected entries counted |
| 12 | Bootstrap check via guard tests |
| 13 | AGENTS.md line + `section-change` → done with user OK (3491d0a, 629271c) |

### Process gotchas met this session

- Handoff said servers were running; they were not (background tasks die with the session). Always curl before claiming.
- Background dev servers are killed at the 2 h limit (`timeout` max 7 200 000 ms); the user's `BASH_MAX_TIMEOUT_MS` would be needed to extend. Don't auto-restart after the max; report it.
- `make dev` runs Bun in background + Vite; killing the Bun pid alone keeps Vite up (offline demo).
- Re-review of a « generic » fix caught an app-wide regression (toaster) — always re-review shared components' blast radius with a grep of call sites.
- Reviewer caught a rule-ordering bug I introduced in my own task brief (12 h clamp before reset check) — re-read spec intent before writing a brief.
- Workflow script edits via Python string slicing broke a template literal once (lost `Tests: \`` prefix) — check with `node --check` after stripping `export`.
- Workflow `resumeFromRunId` reused the cached pre-flight agent after adding the user ruling in plain code (no prompt change) — cheap resume.
- `npm ci` in a new worktree is required (≈75 packages listed at top level); `cp ../../ludinator.db .` for demo data.

### Demo scenarios used (reusable for an end-to-end rehearsal)

- Fest plan 1 (8 steps): admin creates activity + slots on festival days; staff registers names inline; homonym warning; fills to max → waitlist with rank toast; unregister → promotion toast; cut Bun → offline registrations « à envoyer » → restart → sent; admin edits slot/limits; admin « Effacer les noms ».
- Fest plan 2 (5 steps): admin resets Fest; two staff tabs on « Entrées » (totals sync, « Annuler »); correct/delete from the other tab; cut Bun, 3 groups offline, restart, no double count; legacy chart showed entries.
- Fest plan 3 (5 steps): Fréquentation current day; another tab adds an entry (view updates, day kept); CSV opened in a spreadsheet (accents, `;`, columns, zeros); contrast theme; no request to the Bootstrap CDN.
- Offline step technique: kill only the Bun pid on :3000 (`ss -ltnp | grep :3000`), Vite keeps serving; restart with `KEYCLOAK_ADMIN_CLIENT_SECRET=ludinator-admin-dev-secret KEYCLOAK_URL=http://localhost:18080 bun run src/server/server.js` from the checkout.
- Demo DB: copy main `ludinator.db` into the worktree (`cp ../../ludinator.db .`), never demo on main's DB.

## Code Analysis

- **Command flow now**: `ConnectionGateway` (auth, `canExecute` default deny) → `CommandDispatcher.handle(ws, cmd, clients, actor)` → `#acknowledgeDuplicate` if `store.has(id)` (before handler AND right before append, no await between) → `handler.execute(action, payload, actor)` → `store.append({...event, id: command.id}, effects)` → `projection.rebuild()` → broadcast `{type:'state', module, data}`. Admin commands go through `ConnectionGateway.#admin` → `resetModule` directly (own event id).
- **EventStore** (`src/server/EventStore.ts`): `PRAGMA secure_delete = ON` (line 51); `append(event, effects?)` one transaction, effects = names to write/delete; `lastResetAt(module)` (line 134) = `occurred_at` of `MAX(rowid)` reset row; `replayModuleSinceLastReset`; `personNames()`; `replayModule` is test-only now (deferred).
- **Fest handler** (`src/server/fest/FestCommandHandler.ts`): constructor `(projection, ports, now: () => string ISO)`; ports from `CommandDispatcher` include `editionDays` and `lastFestResetAt(): number|null` (line ~70 in dispatcher uses `this.#store.lastResetAt('fest')`). RemoveSlotFromActivity / DeleteActivity require `registrationIds` and use `assertSameRegistrations`.
- **Client** `src/client/WsClient.ts`: `send` (queue `ludinator:queue:<sub>`), `sendNow` (rejects `offline`/`connection-lost`), `pendingCommands()`, `onCommandRejected` with `{id, payload}`, `connected` getter, `NEVER_REPLAYED_MODULES = ['admin']` (line ~83). Known pre-existing bug: connection drop during a replay rejects the caller's promise (« Action impossible. ») though the command stays queued and is applied later.
- **Fest UI**: `src/fest/adapters/ui/FestScreen.ts` (segmented Programme/Entrées/Fréquentation, per-device view via `LocalStorageFestViewStore`), `programme/*`, `entries/EntryCounter.ts`, `attendance/AttendanceView.ts`; wiring `src/fest/wireFest.ts` (`tellEntryRefusal` uses `waitForAction: true`, dedupe set cleared on toast close).
- **Fest application**: `programme/{programmeView,FestView,festRefusals,withoutPending,fixtureFest}.ts`, `entries/{entriesView,fixtureEntries}.ts`, `attendance/{attendanceView,attendanceCsv,fixtureAttendance}.ts`; `src/fest/domain/model/Entry.ts` exports `MAX_ENTRY_COUNT = 99`, `isValidEntryGroup`.
- **Shared**: `src/shared/edition/editionDays.ts` (`festivalDays`, `frenchDateLabel`, `dayNameOf`, `dateOfDay`), `src/shared/ui/{dom,guardedButton,pendingDeletions}.ts` (`replaceKeepingFocus` in guardedButton.ts), shared `ValidationError`, `normalizeName`.
- **Design system additions**: `.ds-card`, `.ds-figures`, `<ds-bar-chart>` (`data`, `label`, `series`), `.ds-table` / `.ds-table-scroll` / `.ds-table__num`, `--color-series-1|2`, `DsToaster.show({message, actionLabel?, onAction?, onClose?, durationMs?, waitForAction?})`.
- **Guards**: `src/shell/pages.test.ts` checks no root HTML page mentions bootstrap, no chart.js in package.json/imports, no Bootstrap CDN; `src/shell/bootstrap.ts` is the app startup module (name unrelated to the library — do not rename).
- **SDD Workflow pattern used** (works well; reuse): Recheck agent (plan vs merged code → ledger pre-flight table + amendments + `blockers[]`; stop if blockers) → per task: base sha → implement (TDD, one commit, report) → review (spec compliance + quality, schema `{specCompliant, issues[]}`) → fix loop (≤4) → verify agent writes `## Completion` with interpretations for the demo. Final review: 4 lenses + triage of task-review minors → dedupe by file:line → adversarial verify (3 skeptics for important, 1 for minor) → one fix wave → scoped re-review.

## Files Changed

### Source code (high level, all on main)
- `src/server/EventStore.ts`, `CommandDispatcher.ts`, `ConnectionGateway.ts` — effects/person_names, reset without delete, lastResetAt, duplicate ack, actor.
- `src/server/fest/{FestCommandHandler,FestProjection,festPayloads}.ts` — registrations/waitlist/promotion, activity edits, erase names, entries.
- `src/server/crew/CrewCommandHandler.ts` — TakeSlot/LeaveSlot/MoveToSlot, own presence, actor.
- `src/server/auth/domain/permissions.ts` — new Crew/Fest actions; sub-counter actions removed (default deny).
- `src/fest/**` — entire new Fest module (domain, application, adapters ui/storage/download, `wireFest.ts`, `fest.ts`).
- `src/crew/application/mySlots/*`, `src/crew/adapters/ui/mySlots/*`, `src/crew/wireCrew.ts` — « Mes créneaux ».
- `src/client/WsClient.ts` — `pendingCommands`, rejection id/payload, `connected`.
- `src/admin/**` — « Effacer les noms des participant·es » (sendNow).
- `src/shared/**` — moved helpers, `PendingDeletions<Item>`.
- `src/design-system/**` — card, figures, bar chart, table, series tokens, toaster opt-in, catalogue sections.
- `fest.html`, other root pages — no Bootstrap; `package.json`/lock — chart.js uninstalled.
- Deleted: `src/fest/domain/model/EntryLog.ts`, sub-counter use cases, `FestEntryCounter`, `FestAttendanceChart`, `bucketBatches`, `wireLegacyEntries`/`wireLegacyAttendance`, `src/shared/escapeHtml.ts`.

### Tests
- New/updated tests across all of the above; notable: `FestIntegration.test.ts` (rehearsal refused after reset, 12 h clamp), `CommandDispatcher.test.ts` (duplicate ack), `DsToaster.test.ts` (default replace + opt-in wait), `AppShell.test.ts` (notifyRejected immediate over undo toast), `catalogue.test.ts` (axe 20 s), `pages.test.ts` (no Bootstrap/chart.js).

### Docs
- `AGENTS.md`; Fest spec; 4 plans; 3 new deferred docs + crew-my-slots deferred doc; `docs/design-system.md`.

### Data / local (git-ignored)
- `.superpowers/*-ledger.md` copies; `.superpowers/fest-recon/`; main `ludinator.db` untouched by Fest demos.

## User Feedback & Preferences (REQUIRED — never omit)

- Standing rule (verbatim): « suit bien les principes d'archi deja present: tdd strict, clean archi hexa. arrete toi de temps en temps pour me montrer et fait des relectures regulieres. ne sort pas du design system . »
- **Never push.** Merge locally only on explicit request (« fusionne localement dans main », « ok fusionne », « oui »).
- Wants demos with URLs and a scenario; asks « redonne les urls a tester », « c'est quoi l'url du keycloack ».
- Drives the server during demos: « stop le serveur » (meant Bun only for the offline step), « relance », « tu peux arreter les serveur ».
- Prefers terse decisions: « 1 ok 2 ok 3 ok mais un peu long 4 ok 5 ok », « garde a pour l'instant », « ok pour les 2 propositions ».
- Wants copy short (« un peu long »).
- Practical festival thinking: activities run late (« c'est pas grave »), two Noé fine, people come back to the stand, one phone per role at the desk, attendance to plan volunteers and crêpes next year, empty hours at 0 in CSV « plus facile a lire ».
- Asks « c'est quoi les decisions? » and « c'est a dire? » — explain concretely with an example before asking.
- Asks « on en est ou ? » after breaks — give a short status.
- Privacy: never send the user's email anywhere. Replies in French when the user writes French; UI copy French, tutoiement, inclusive « ·e ».
- Never touch `VIBE.md`, `docker-compose.override.yml`; stop only my own background tasks.

## Where We're Going

1. Nothing is planned by the user. Ask what's next; candidates: (a) triage the 9 deferred docs (~197 points) into a short « avant le festival » list for user decisions; (b) a full end-to-end rehearsal of a festival day across Crew + Fest + Admin on a DB copy; (c) decide about pushing `main` (210 commits ahead) — only on explicit request.
2. If the user picks hardening: start with the pre-existing `WsClient` replay-drop bug (false « Action impossible. »), Fest offline « Désinscrire/Corriger » without « à envoyer » overlay, `.ds-clear-bottom-nav` dead code (Bootstrap gone).
3. Keep the same process: plan → user approval → SDD Workflow → demo → final review → merge on request.

## Risks & Blockers

- Background dev servers die after 2 h (`BASH_MAX_TIMEOUT_MS`); restart on request, can't extend from a shell.
- Keycloak container is stopped; `docker start ludinator-keycloak-1` (realm already imported).
- Repeated `admin/ResetModule` is not deduplicated (documented); safe only because it's `sendNow`.
- `sso` worktree (locked) exists — unrelated branch; don't touch.

## Open Questions

- What does the user want next (triage, rehearsal, push, SSO branch)?
- When/if to push `main` to origin.

## Quick Start for Next Session

```bash
cat AGENTS.md
cat /home/caroline/.claude/projects/-home-caroline-workspace-ludinator/memory/ux-redesign-progress.md
ls docs/superpowers/deferred/
git log --oneline -6          # expect 5090b8f on top
npm test && npm run test:server && npm run type-check && npm run build   # 1462 / 359
# Next action: follow PLAN_fest-phase-complete_2026-12-20.md Phase 1 (deferred triage)
```

## Session Closed
**Closed at:** 2026-12-20T22:20:29+01:00
**Commit:** the `session: fest-phase-complete` commit that includes this note
**Session status:** Handed off to next session (plan: PLAN_fest-phase-complete_2026-12-20.md)
