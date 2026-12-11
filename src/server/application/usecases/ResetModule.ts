import { EventStore } from '../../EventStore'
import { EventId, ModuleName } from '../../../shared/types'

export class ResetModule {
  constructor(private eventStore: EventStore) {}

  async execute(module: ModuleName): Promise<void> {
    // Clear all events for the module being reset
    this.eventStore.clearModule(module)

    // Record the reset in admin module
    const eventId: EventId = crypto.randomUUID()
    this.eventStore.append({
      id: eventId,
      module: 'admin',
      type: 'ModuleResetInitiated',
      aggregateId: null,
      payload: { module },
      occurredAt: new Date().toISOString()
    })
  }
}
