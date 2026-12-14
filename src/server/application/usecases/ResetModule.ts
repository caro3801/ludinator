import { EventStore } from '../../EventStore'
import { EventId, ModuleName } from '../../../shared/types'

export class ResetModule {
  constructor(private eventStore: EventStore) {}

  /** Records the reset; the module's past events stay in the journal (projections skip them). */
  async execute(module: ModuleName): Promise<void> {
    const eventId: EventId = crypto.randomUUID()
    this.eventStore.resetModule(module, {
      id: eventId,
      module: 'admin',
      type: 'ModuleResetInitiated',
      aggregateId: null,
      payload: { module },
      occurredAt: new Date().toISOString()
    })
  }
}
