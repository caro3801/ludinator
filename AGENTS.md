# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

**Ludinator** is a festival management web app built with vanilla HTML5/Web Components, organized into two modules:

- **Crew** — volunteer & schedule management
- **Fest** — activities & ticket entry counting

Each festival edition is managed independently. Data is persisted by a Bun WebSocket server (SQLite event store); the client keeps an offline queue.

## Tech stack

- Native Web Components (no JS framework)
- In-house design system (`src/design-system/`); Bootstrap is being phased out screen by screen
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
```

Always use `npm test`, not bare `npx vitest`: on recent Node the built-in `localStorage` breaks jsdom, and the npm script sets `NODE_OPTIONS=--no-experimental-webstorage`.

Design-system catalogue (dev only): `/design-system.html` on the dev server.

## Design system

**Never step outside the design system.** Screens use only its components and tokens (no hard-coded colours, spacing, z-index or `style` attributes). If something is missing, add it to the design system first (test first, contrast pair, catalogue section). Rules, tokens, components and guard tests: [`docs/design-system.md`](docs/design-system.md).
