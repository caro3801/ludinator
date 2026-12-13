import { EventStore, type EventEffects } from './EventStore'
import { CrewCommandHandler } from './crew/CrewCommandHandler'
import { CrewProjection } from './crew/CrewProjection'
import { FestCommandHandler } from './fest/FestCommandHandler'
import { FestProjection } from './fest/FestProjection'
import type { Actor } from './auth/domain/Actor'
import { EventId } from '../shared/types'

interface DomainEventBase {
  type: string
  module: string
  aggregateId: string | null
  payload: unknown
  occurredAt: string
  /** Applied with the event in one transaction; never stored in the payload. */
  effects?: EventEffects
}

interface ModuleHandler {
  execute(action: string, payload: unknown, actor: Actor): DomainEventBase | Promise<DomainEventBase>
}

interface ModuleProjection {
  rebuild(): unknown
}

type ModuleName = 'crew' | 'fest'

interface Command {
  id: EventId
  module: string
  action: string
  payload: unknown
}

/** Anything a message can be sent to (a Bun ServerWebSocket, or a test double). */
export interface MessageSink {
  send(message: string): unknown
}

interface Snapshot {
  module: string
  data: unknown
}

/**
 * Dispatches commands to the appropriate handler and broadcasts state updates
 */
export class CommandDispatcher {
  readonly #store: EventStore
  readonly #handlers: Record<ModuleName, ModuleHandler>
  readonly #projections: Record<ModuleName, ModuleProjection>

  constructor(eventStore?: EventStore) {
    this.#store = eventStore ?? new EventStore()
    const crewProjection = new CrewProjection(this.#store)
    const festProjection = new FestProjection(this.#store)
    this.#projections = {
      crew: crewProjection,
      fest: festProjection,
    } as const
    this.#handlers = {
      // Cross-module reads go through closures, called only by the cases that need them.
      crew: new CrewCommandHandler(crewProjection, {
        slotDays: () => (festProjection.rebuild().activities).flatMap((a) => a.slots.map((slot) => slot.window.day)),
      }),
      fest: new FestCommandHandler(festProjection, {
        editionDays: () => crewProjection.rebuild().editionDays,
      }),
    } as const
  }

  /**
   * Handle an incoming command from a WebSocket client.
   * The resulting state is broadcast to `clients` only (the caller decides who may receive it).
   */
  async handle(ws: MessageSink, command: Command, clients: Iterable<MessageSink>, actor: Actor): Promise<void> {
    const module = command.module as ModuleName
    const handler = this.#handlers[module]
    if (!handler) {
      ws.send(JSON.stringify({ id: command.id, ok: false, error: `Unknown module: ${module}` }))
      return
    }
    try {
      const { effects, ...domainEvent } = await handler.execute(command.action, command.payload, actor)
      // Use command.id as event id for idempotency - same command won't create duplicate events
      this.#store.append({ ...domainEvent, id: command.id }, effects)
      ws.send(JSON.stringify({ id: command.id, ok: true }))
      const state = this.#projections[module].rebuild()
      const msg = JSON.stringify({ type: 'state', module, data: state })
      for (const client of clients) {
        client.send(msg)
      }
    } catch (err) {
      const error = err as Error
      ws.send(JSON.stringify({ id: command.id, ok: false, error: error.message }))
    }
  }

  /**
   * Get snapshots of all module states
   */
  snapshots(): Snapshot[] {
    return Object.entries(this.#projections).map(([module, projection]) => ({
      module,
      data: projection.rebuild(),
    }))
  }
}
