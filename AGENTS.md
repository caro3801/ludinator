# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

**Ludinator** is a festival management web app built with vanilla HTML5/Web Components, organized into two modules:

- **Crew** — volunteer & schedule management
- **Fest** — activities & ticket entry counting

Each festival edition is managed independently. Data is persisted by a Bun WebSocket server (SQLite event store); the client keeps an offline queue.

## Tech stack

- Native Web Components (no JS framework)
- In-house design system (`src/design-system/`), used by every page; Bootstrap and Chart.js have been removed
- TypeScript / ES modules, built with Vite
- Bun WebSocket server + SQLite event store (`src/server/`)

## Architecture

Strict hexagonal architecture per module:

```
src/
  <module>/
    domain/          # Pure domain: entities, value objects, aggregates — zero technical deps
    application/     # Use cases (application services)
    ports/           # Interface definitions (storage, UI events)
    adapters/
      ui/            # Web Components, DOM event handlers
      storage/       # localStorage / IndexedDB adapters
```

### DDD building blocks

- **Entities**: have identity (e.g., `Volunteer`, `Post`, `Activity`)
- **Value Objects**: immutable, equality by value (e.g., `TimeSlot`, `Price`)
- **Aggregates**: enforce invariants (e.g., `Post` owns its `TimeSlot`s and validates conflict-free assignment)
- **Use Cases**: orchestrate domain objects, call ports — never touch the DOM or storage directly

### CQRS and Event Sourcing (mandatory)

Every module is CQRS + Event Sourcing, end to end:

- **Commands** (writes): the client sends `{ id, module, action, payload }` over the WebSocket (`src/client/WsClient.ts`, with an offline queue kept per user under `ludinator:queue:<sub>`). Server-side flow: the connection first identifies with an `{ type: 'auth', token }` message (the reply carries `expiresIn`; the client renews its token on the same socket 35 s before, and the server refuses a renewal for another account) → `ConnectionGateway` (`src/server/ConnectionGateway.ts`) checks the role on every command with `canExecute` (`src/server/auth/domain/permissions.ts`, **default deny**: an action missing from `PERMISSIONS` is refused) → `CommandDispatcher` routes it to the module's command handler (`src/server/<module>/<Module>CommandHandler.ts`), which validates the payload and the domain and returns a **domain event**. The command `id` becomes the event id, so replays are idempotent: a command whose id is already stored is acknowledged `{ id, ok: true, duplicate: true }` without running again. Exception: `admin` commands bypass `CommandDispatcher` (`ConnectionGateway` resets the module directly) and their event gets its own id, so a repeated `admin/ResetModule` is not detected as a duplicate.
- **Irreversible commands** (e.g. `admin/ResetModule`, `fest/ErasePersonNames`) go through `WsClient.sendNow`: sent only over an identified connection, never queued, never replayed. The offline queue only refuses to replay `admin` commands (`NEVER_REPLAYED_MODULES`), so `fest/ErasePersonNames` is protected only because `AdminPanel` sends it with `sendNow`: never send an irreversible command with `send`.
- **Events** are the source of truth: they are appended to the SQLite `EventStore` (`src/server/EventStore.ts`) and never updated or deleted. Resetting a module is itself an event (`ModuleResetInitiated`, module `admin`): no event is deleted, projections replay only what follows the last reset.
- **Exception — participant names (Fest)**: they are kept outside the event log, in the SQLite `person_names` registry, so they can be erased after the festival (admin « Effacer les noms des participant·es », `fest/ErasePersonNames` → `PersonNamesErased`; a Fest reset also wipes them). Events carry only registration ids; the handler returns the names as `EventEffects`, and `EventStore.append(event, effects)` writes the event and the names in one transaction. The Fest projection joins the registry. Never put a name back in an event payload.
- **Queries** (reads): state comes only from **projections** (`src/server/<module>/<Module>Projection.ts`), rebuilt by replaying events and broadcast to every client as `{ type: 'state', module, data }`. The UI reads the projected state, never the event log.
- New features add a command, its `PERMISSIONS` entry, its event(s), the handler case and the projection case — each with tests first. Never write state directly or mutate past events.

### Key invariant

A volunteer cannot be assigned to two posts at overlapping time slots. Conflict detection lives in the domain layer.

## Development method (mandatory)

Work **strictly TDD and iteratively**:

1. Model the domain for the feature
2. Write tests (before implementation)
3. Implement the minimum to pass tests
4. Refactor if needed
5. Stop and wait for validation before continuing

**Never generate the whole project at once.**

## Commands

```bash
npm test                         # all client tests (Vitest + jsdom)
npm test -- src/design-system    # tests under a path (or a single file)
npm run test:server              # server tests (= bun test src/server/)
npm run type-check               # tsc --noEmit
npm run build                    # type-check + Vite build
npm run tokens                   # regenerate src/design-system/tokens/tokens.generated.css
make dev                         # Vite + Bun server
make keycloak                    # dev Keycloak (Docker Compose) on http://localhost:8080
```

Always use `npm test`, not bare `npx vitest`: on recent Node the built-in `localStorage` breaks jsdom, and the npm script sets `NODE_OPTIONS=--no-experimental-webstorage`.

Design-system catalogue (dev only): `/design-system.html` on the dev server.

## Identification (Keycloak)

Identification is OIDC against Keycloak, with realm roles `admin` and `staff`. The dev Keycloak 26.4 (`make keycloak`, `docker-compose.yml`) imports `keycloak/realm-ludinator.json` — **dev only, never import this realm in production**:

- Host port `KEYCLOAK_PORT` (default `8080`), so URL `http://localhost:${KEYCLOAK_PORT}` (console: `admin` / `admin`), realm `ludinator`, public PKCE client `ludinator-web`.
- Dev accounts, **dev only** (password = username): `admin` (role admin), `staff` (role staff), `visiteur` (no role).
- The server reads `KEYCLOAK_URL` (default `http://localhost:8080`), `KEYCLOAK_REALM` (`ludinator`) and `KEYCLOAK_CLIENT_ID` (`ludinator-web`) and publishes them at `GET /auth-config.json`. `KEYCLOAK_URL` must be the **public URL the browser reaches** (it is also the token issuer): change it together with `KEYCLOAK_PORT`.
- The dev realm allows **self-registration** (`registrationAllowed`) and declares a confidential service-account client `ludinator-admin` (no browser flow, no direct grants) whose service account has the `realm-management` roles `view-realm`, `view-users` and `manage-users`. `manage-users` is broad (a leaked secret can grant roles or reset passwords), so keep the secret out of the repo in production. Its secret in the realm is `ludinator-admin-dev-secret` — **dev only**.
- The server reads `KEYCLOAK_ADMIN_CLIENT_ID` (default `ludinator-admin`) and `KEYCLOAK_ADMIN_CLIENT_SECRET` (no default: without it `AuthConfig.admin` is `null`). They are never published by `/auth-config.json`; in dev, set `KEYCLOAK_ADMIN_CLIENT_SECRET=ludinator-admin-dev-secret`.
- The realm is French-only (`defaultLocale: "fr"`). Sign-ups use the e-mail as username (`registrationEmailAsUsername`); the dev accounts keep their usernames.
- Login theme `ludinator` (`keycloak/themes/ludinator/login/`, parent `base`, mounted read-only by compose). Its CSS `resources/css/ds.css` is **generated** from the design system by `npm run keycloak-theme` (also run by `npm run tokens`); a sync test fails if it drifts. All texts live in `messages/messages_fr.properties`: every `msg("…")` of the templates must exist there.
- Google sign-in: the client id comes from `.env.keycloak` (`GOOGLE_CLIENT_ID`, substituted **at realm import**); the client secret comes from Keycloak's file vault (`secrets/ludinator_google-client-secret`, `--vault=file --vault-dir=/run/secrets`, referenced as `${vault.google-client-secret}`), never from the realm, the database or the environment. `make keycloak` creates both files if missing (mode 600), so Keycloak starts without Google (the Google button then fails). The secret file must be readable by container uid 1000. Step-by-step in `secrets/README.md`. Never commit `.env.keycloak` or `secrets/*`.
- Discord sign-in: Keycloak's generic `oauth2` provider (alias `discord`, `guiOrder` 1, Google 2; the login theme shows « Continuer avec Discord » as the primary button, Google as secondary, with Phosphor logos). Same pattern as Google: client id `DISCORD_CLIENT_ID` in `.env.keycloak` (substituted at realm import), secret in the vault file `secrets/ludinator_discord-client-secret` (`${vault.discord-client-secret}`; `make keycloak` creates an empty placeholder). Discord gives no first/last name: the first login asks Prénom and Nom on « Compléter ton profil ». `trustEmail` is `false` with the default first broker login flow, so linking to an existing account with the same e-mail asks for proof. Broker error messages are in the theme (French, tutoiement). Step-by-step in `secrets/README.md`.
- Passkeys: the realm has a WebAuthn Passwordless policy with passkeys enabled (`webAuthnPolicyPasswordlessPasskeysEnabled`, rpEntityName `Ludinator`); the login page offers « Se connecter avec une passkey ». The « Moi » panel has « Ajouter une passkey » (`AuthSession.addPasskey()` → `kc.login({ action: 'webauthn-register-passwordless' })`), with « Plus tard » on the Keycloak page; it is disabled offline. Passkeys only work on `localhost` or HTTPS. There is **no automatic offer after the first sign-in**: Keycloak 26.4 cannot skip a required action the app did not start.
- The realm declares the full list of 14 required actions, because a declared list replaces Keycloak's defaults at import: **review it on every Keycloak upgrade**.
- Accepted dev risk: someone can register with another member's e-mail (no e-mail verification, no SMTP in dev). Likewise, someone can sign in with Discord using another member's unverified e-mail and squat that address; there is no takeover without SMTP, because linking to the existing account needs re-authentication. **Re-check this before adding SMTP**: « verify existing account by e-mail » could then link the victim's identity to the squatter's account (a realm test fails while `smtpServer` is set, to force that re-check).
- Keycloak only imports the realm when it does not exist yet: to pick up changes to `keycloak/realm-ludinator.json`, run `docker compose down -v` then `make keycloak` (with `KEYCLOAK_PORT=<port>` if you use a non-default port).

## Design system

**Never step outside the design system.** Screens use only its components and tokens (no hard-coded colours, spacing, z-index or `style` attributes). If something is missing, add it to the design system first (test first, contrast pair, catalogue section). Rules, tokens, components and guard tests: [`docs/design-system.md`](docs/design-system.md).
