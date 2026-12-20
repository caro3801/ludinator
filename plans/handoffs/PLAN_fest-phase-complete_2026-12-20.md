# Pre-festival readiness: triage the deferred points, rehearse a festival day end to end, fix what the user picks

**Date:** 2026-12-20
**Status:** PLANNED
**Bead(s):** none (`bd` not installed)
**Epic:** UX redesign — after the last phase (Fest) of the spec order
**Chain:** `standalone-2ef6b753` seq `2` (copied from paired handoff)
**Context:** See `HANDOFF_fest-phase-complete_2026-12-20.md` for session data, test results, and prior approaches.

---

## Problem Statement

Every phase of the UX redesign spec order is merged into local `main` (`5090b8f`; 1462 client / 359 server tests green; 210 commits ahead of `origin/main`, never pushed). What remains is scattered: 9 deferred docs hold ~197 bullet lines, some already stale (fixed later this session), a few that matter before a real festival (deployment reset of the edition, offline-queue edge cases, security notes), and many cosmetic ones. Nobody has run Crew + Fest + Admin together as one festival day since the merges. The user has not said what's next — so the plan starts by giving the user a short, decided list, then rehearses, then fixes only what the user approves. See « Deferred items most relevant before a real festival » and « Deferred items already STALE » in the handoff.

## Key Findings

- Deferred points were triaged only per plan; nobody has looked across all 9 docs → drives Phase 1.
- At least 3 deferred items are stale (idempotent ack b1423a6, reset without delete 6a98f41, SubCounter admin actions gone 0326ff7) → Phase 1 marks them resolved.
- Deployment item: existing data may still carry `edition-2024` until Crew and Fest are reset from `/admin.html` → Phase 2 rehearsal checks it on a DB copy.
- Each plan was demoed alone; cross-module paths (festival days shared Crew↔Fest, Fest reset vs entries/names, staff landing on « Mes créneaux » then Fest) were never exercised together → Phase 2.
- Known pre-existing `WsClient` bug: a replay interrupted by a connection drop rejects the caller with « Action impossible. » though the command is applied later → likely Phase 3 candidate.
- The user decides tersely from a numbered list with a recommendation per item (« 1 ok 2 ok 3 ok mais un peu long ») → Phase 1 output format.
- Process that worked: plan → approval → SDD Workflow (recheck/implement/review/fix) → demo → final review with adversarial verify → merge on request → Phase 3 reuses it.

## Anti-Goals (What NOT To Do)

- Do NOT push to origin, and do NOT merge without an explicit « fusionne » / « oui ».
- Do NOT start fixing deferred items before the user picks them (AGENTS.md: stop and wait for validation; user rule « arrête-toi de temps en temps pour me montrer »).
- Do NOT edit `ludinator.db` rows or demo on main's DB — copies only; data changes only through commands.
- Do NOT make shared-component changes (toaster, drawer, WsClient) without grepping every call site and adding a regression test for other screens (the `7007577` toaster regression).
- Do NOT touch `VIBE.md`, `docker-compose.override.yml`, or the locked `sso` worktree.

## Plan

### Phase 1: Cross-doc deferred triage → one decision list for the user

**Goal:** Turn ~197 deferred bullets into one short French list the user can answer by number.

**Why this approach:** the per-plan docs were triaged in isolation; several items are stale and a few are festival-critical. The user answers numbered lists with recommendations fastest.

- Read all 9 files in `docs/superpowers/deferred/`.
- For each bullet, check the current code (grep identifiers, read the function) and classify: **stale** (already fixed — cite commit), **before the festival** (data loss, wrong count, blocked desk, security exposure, deployment step), **later** (cosmetic, refactor, test hygiene).
- Known stale to confirm: crew-accounts « Rejouer une commande déjà stockée » (b1423a6); keycloak-roles « ResetModule supprime des événements » (6a98f41); keycloak-roles « Actions admin non validées » — check what remains for Crew admin payloads.
- Known « before the festival » candidates to verify: edition-2024 reset (app-shell « Déploiement »); `WsClient` replay-drop false refusal; Fest offline « Désinscrire/Corriger » without « à envoyer » overlay; offline queues of other accounts never cleaned on shared phones; `CreateVolunteer` homonym check never fires; volunteer name length unbounded; projection O(n²) on entries (measure with ~2 000 entries).
- Write `docs/superpowers/deferred/2026-12-20-triage-avant-festival.md` (French): « Déjà corrigé » (with commits), « Avant le festival » (numbered, each with problem in one concrete sentence + example, a recommendation, rough size S/M/L), « Plus tard » (grouped, one line each).
- In each source deferred doc, mark stale items « **résolu** (commit) » like earlier docs did.
- Present the « Avant le festival » list to the user in chat, short, numbered, one recommendation each; ask which to do. STOP.

**Files:** new `docs/superpowers/deferred/2026-12-20-triage-avant-festival.md`; edits to the 9 deferred docs (stale markers only).
**Validates with:** every bullet of the 9 docs appears exactly once in the triage (count check: ~197); each « stale » has a commit; user answers the list.
**Rollback:** `git revert` the docs commit.

### Phase 2: End-to-end festival-day rehearsal on a DB copy

**Goal:** Prove Crew + Fest + Admin work together on one day, offline included, and record any real bug.

**Why this approach:** each plan was demoed alone; cross-module paths were never run together. A rehearsal finds integration bugs the per-plan reviews could not.

- Worktree `.worktrees/rehearsal` (or a detached copy), `npm ci`, `cp ../../ludinator.db .`; `docker start ludinator-keycloak-1`; `KEYCLOAK_ADMIN_CLIENT_SECRET=ludinator-admin-dev-secret KEYCLOAK_URL=http://localhost:18080 make dev`.
- Script (automate what's automatable with a Bun script that sends commands through `CommandDispatcher` on the copy; the rest is the user's manual demo): admin sets edition days → resets Crew and Fest (check `edition-2024` disappears) → creates posts/slots and activities/slots on festival days → links staff account → staff lands on « Mes créneaux », takes a slot → staff registers names, waitlist, promotion → counter on a 2nd tab, 30 groups → Bun cut, 10 groups + 3 registrations offline → restart, no double count → Fréquentation + CSV → admin erases names → Fest reset → entries/attendance empty, Crew untouched.
- Measure: projection rebuild time with ~2 000 entries (Bun script appending RecordEntry via the dispatcher on the copy) — record ms before/after.
- Log every anomaly with steps in `docs/superpowers/deferred/2026-12-20-repetition.md`; show the user; STOP for their pick (merge with Phase 1 list).

**Files:** new rehearsal note; optional throwaway Bun script in `/tmp` (not committed).
**Validates with:** scenario passes or each failure is written with exact steps; rebuild time recorded.
**Rollback:** nothing to roll back (copy DB, no code).

### Phase 3: Fix the items the user picked (SDD, one branch)

**Goal:** Implement only the approved items, TDD, reviewed, demoed.

**Why this approach:** this exact loop shipped 4 plans with 0 escaped Important bugs; re-review caught the one regression.

- Write a short plan `docs/superpowers/plans/2026-12-2x-avant-festival.md` (writing-plans skill), one task per approved item, exact French copy fixed, Review Focus listing cross-screen effects. Get user approval.
- Branch/worktree `avant-festival`; SDD via Workflow (reuse the SDD script pattern in the handoff Code Analysis: recheck → implement → review → fix ≤4 → verify).
- Likely task shapes: `WsClient` replay-drop → keep the caller's promise pending until the command leaves the queue (ack or definitive refusal), test with a fake socket dropping mid-flush; Fest offline cancel/correct overlay → extend `pendingRegistrations` to queued `CancelRegistration`/`UpdateRegistration`; queue cleanup → on logout drop `ludinator:queue:<other sub>` after confirm, or on login purge queues older than N days (user decides); homonym check → compare `v.name` on plain objects + LinkAccount path.
- Any shared-component change: grep all call sites, add one regression test per other module.
- Demo the fixes; final review (4 lenses + adversarial verify); deferred doc; merge only on request.

**Files:** depends on picks; expect `src/client/WsClient.ts`, `src/fest/adapters/ui/programme/pendingRegistrations.ts`, `src/server/crew/CrewCommandHandler.ts`, tests.
**Validates with:** `npm test` ≥ 1462 + new, `npm run test:server` ≥ 359 + new, type-check, build; demo validated.
**Rollback:** drop the branch; main untouched until merge.

### Phase 4: Push decision (only if the user asks)

**Goal:** Get `main` to origin when the user wants it.

**Why this approach:** standing rule « never push »; 210 local commits are a single point of failure.

- Ask once, after Phase 3 merge: « Je pousse `main` (N commits) sur origin ? » — default no.
- If yes: `git fetch`, check `origin/main` didn't move (`git rev-list --count main..origin/main` = 0), push; else report divergence and stop.

**Files:** none.
**Validates with:** `git status` shows up to date with origin.
**Rollback:** none needed if not pushed.

## Dependencies & Order

- Phase 1 → user answer → Phase 3. Phase 2 can run right after Phase 1 is presented (independent, read-only on code), and its findings join the pick list.
- Phase 3 needs the user's picks from Phase 1 (+2). Phase 4 only after Phase 3 merge and an explicit request.

## Risks & Mitigations

- Triage misclassifies an item as stale → require a commit hash + a grep/test reference for every « déjà corrigé ».
- Rehearsal needs Keycloak/Docker → `docker start ludinator-keycloak-1`; if Docker is denied, ask the user to start it.
- Dev servers die at 2 h → plan the rehearsal in one sitting; restart on request only.
- Shared-component fixes regress other screens (seen with the toaster) → call-site grep + cross-module regression tests + scoped re-review.
- The user may want something else entirely (SSO branch, new feature) → Phase 1 message ends by asking; follow the user.

## Success Criteria

- Minimum: triage doc committed with every deferred bullet classified; stale ones marked in source docs; user has a numbered « avant le festival » list.
- Full: rehearsal run end to end with results written; user-picked fixes merged with tests green (≥ 1462 / ≥ 359), demo validated, final review clean; `main` pushed only if asked.

## Quick Start

```bash
# Restore full context
cat plans/handoffs/HANDOFF_fest-phase-complete_2026-12-20.md

# Key files for Phase 1
ls docs/superpowers/deferred/
cat docs/superpowers/deferred/2026-12-11-crew-accounts-deferred.md docs/superpowers/deferred/2026-12-11-keycloak-roles-deferred.md
cat docs/superpowers/deferred/2026-12-11-app-shell-deferred.md

# Baseline
git log --oneline -3     # expect 5090b8f
npm test && npm run test:server   # 1462 / 359

# First concrete action
for f in docs/superpowers/deferred/*.md; do echo "$(grep -c '^- ' $f) $f"; done   # then classify bullet by bullet
```
