import { Database } from 'bun:sqlite'
import { EventId } from '../shared/types'

interface StoredEventRow {
  id: EventId
  module: string
  type: string
  aggregate_id: string | null
  payload: string
  occurred_at: string
}

interface DomainEvent {
  id: EventId
  module: string
  type: string
  aggregateId?: string | null
  payload: unknown
  occurredAt: string
}

interface ReplayedEvent {
  id: EventId
  module: string
  type: string
  aggregate_id: string | null
  payload: unknown
  occurred_at: string
}

/**
 * Side effects applied together with an event, in the same transaction.
 * They live outside the journal: participant names are never stored in an event.
 */
export interface EventEffects {
  setNames?: { registrationId: string; name: string }[]
  deleteNames?: string[]
  eraseNames?: boolean
}

/**
 * Event storage using SQLite via Bun.
 * The journal (`events`) is append-only; `person_names` is the erasable names registry.
 */
export class EventStore {
  readonly #db: Database

  constructor(path: string = 'ludinator.db') {
    this.#db = new Database(path)
    // Erased names are overwritten on disk, not only unlinked (the registry is meant to be erasable).
    this.#db.run('PRAGMA secure_delete = ON')
    this.#db.run(`
      CREATE TABLE IF NOT EXISTS events (
        id TEXT PRIMARY KEY,
        module TEXT NOT NULL,
        type TEXT NOT NULL,
        aggregate_id TEXT,
        payload TEXT NOT NULL,
        occurred_at TEXT NOT NULL
      )
    `)
    this.#db.run(`
      CREATE TABLE IF NOT EXISTS person_names (
        registration_id TEXT PRIMARY KEY,
        name TEXT NOT NULL
      )
    `)
  }

  /**
   * Append an event and apply its effects in one transaction:
   * if the event cannot be inserted (e.g. duplicate id), no effect is applied.
   */
  append(event: DomainEvent, effects: EventEffects = {}): void {
    this.#db.transaction(() => {
      this.#db.run(
        `INSERT INTO events (id, module, type, aggregate_id, payload, occurred_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [event.id, event.module, event.type, event.aggregateId ?? null, JSON.stringify(event.payload), event.occurredAt]
      )
      if (effects.eraseNames) {
        this.#db.run(`DELETE FROM person_names`)
      }
      for (const registrationId of effects.deleteNames ?? []) {
        this.#db.run(`DELETE FROM person_names WHERE registration_id = ?`, [registrationId])
      }
      for (const { registrationId, name } of effects.setNames ?? []) {
        this.#db.run(
          `INSERT INTO person_names (registration_id, name) VALUES (?, ?)
           ON CONFLICT(registration_id) DO UPDATE SET name = excluded.name`,
          [registrationId, name]
        )
      }
    })()
  }

  /** Whether an event with this id is already stored (in any module). */
  has(id: EventId): boolean {
    return this.#db.query(`SELECT 1 FROM events WHERE id = ?`).get(id) !== null
  }

  /**
   * Current participant names, by registration id
   */
  personNames(): ReadonlyMap<string, string> {
    const rows = this.#db
      .query(`SELECT registration_id, name FROM person_names`)
      .all() as { registration_id: string; name: string }[]
    return new Map(rows.map((row) => [row.registration_id, row.name]))
  }

  /**
   * Record the reset of a module. No event is deleted: projections replay only what
   * follows the last reset. A Fest reset also erases the names, in the same transaction.
   */
  resetModule(module: string, resetEvent: DomainEvent): void {
    this.append(resetEvent, { eraseNames: module === 'fest' })
  }

  /**
   * Every stored event of a module, reset or not (the raw journal), in append order
   */
  replayModule(module: string): ReplayedEvent[] {
    const rows: StoredEventRow[] = this.#db
      .query(`SELECT id, module, type, aggregate_id, payload, occurred_at FROM events WHERE module = ? ORDER BY rowid ASC`)
      .all(module) as StoredEventRow[]
    return rows.map((row) => ({ ...row, payload: JSON.parse(row.payload) }))
  }

  /**
   * When the last reset of a module happened (ISO), null if never: the same reset row
   * `replayModuleSinceLastReset` starts after (append order, not the clock).
   */
  lastResetAt(module: string): string | null {
    const row = this.#db
      .query(`SELECT occurred_at FROM events WHERE rowid = (SELECT MAX(rowid) FROM events WHERE module = 'admin' AND type = 'ModuleResetInitiated' AND json_extract(payload, '$.module') = ?)`)
      .get(module) as { occurred_at: string } | null
    return row?.occurred_at ?? null
  }

  /**
   * The events of a module appended after its last reset, in append order (rowid): snapshot events must
   * replay in the order they were computed, whatever the server clock did. "After" is append order too.
   */
  replayModuleSinceLastReset(module: string): ReplayedEvent[] {
    const lastReset = this.#db
      .query(`SELECT MAX(rowid) AS reset_rowid FROM events WHERE module = 'admin' AND type = 'ModuleResetInitiated' AND json_extract(payload, '$.module') = ?`)
      .get(module) as { reset_rowid: number | null }

    const rows: StoredEventRow[] = this.#db
      .query(`SELECT id, module, type, aggregate_id, payload, occurred_at FROM events WHERE module = ? AND rowid > ? ORDER BY rowid ASC`)
      .all(module, lastReset.reset_rowid ?? 0) as StoredEventRow[]

    return rows.map((row) => ({ ...row, payload: JSON.parse(row.payload) }))
  }
}
