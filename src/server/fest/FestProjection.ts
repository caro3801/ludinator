import { EventStore } from '../EventStore'
import { ActivityId, EntryId, FestSlotId, RegistrationId } from '../../shared/types'

interface TimeWindow {
  day: string
  startTime: string
  endTime: string
}

/** A registration as written in the events: never a name (old events may still carry one). */
interface StoredRegistration {
  id: RegistrationId
  waitlisted?: boolean
  promotedAt?: string | null
}

interface StoredSlot {
  id: FestSlotId
  activityId: ActivityId
  window: TimeWindow
  minParticipants: number | null
  maxParticipants: number | null
  registrations: StoredRegistration[]
}

interface StoredActivity {
  id: ActivityId
  name: string
  location: string | null
  slots: StoredSlot[]
}

/** A projected registration: the name comes from the names registry only (null when absent). */
interface Registration {
  id: RegistrationId
  waitlisted: boolean
  /** Position on the waitlist (1, 2…), null when registered. */
  rank: number | null
  promotedAt: string | null
  personName: string | null
}

interface Slot extends Omit<StoredSlot, 'registrations'> {
  registrations: Registration[]
  registeredCount: number
  waitlistCount: number
}

interface Activity extends Omit<StoredActivity, 'slots'> {
  slots: Slot[]
}

interface Batch {
  id: string
  adults: number
  children: number
  families: number
  recordedAt: number
}

interface SubCounter {
  id: string
  label: string
  batches: Batch[]
}

interface EntryLog {
  id: EntryId
  editionId: string
  subCounters: SubCounter[]
}

interface FestState {
  activities: Activity[]
  entryLog: EntryLog | null
}

/** The replayed journal, before the names registry is joined. */
interface StoredState {
  activities: StoredActivity[]
  entryLog: EntryLog | null
}

const INITIAL_STATE: StoredState = { activities: [], entryLog: null }

// Event payload types for type-safe event handling
type ActivityCreatedEvent = { type: 'ActivityCreated'; payload: StoredActivity }
type ActivityNameUpdatedEvent = { type: 'ActivityNameUpdated'; payload: StoredActivity }
type ActivityLocationUpdatedEvent = { type: 'ActivityLocationUpdated'; payload: StoredActivity }
type SlotUpdatedInActivityEvent = { type: 'SlotUpdatedInActivity'; payload: StoredActivity }
type SlotRemovedFromActivityEvent = { type: 'SlotRemovedFromActivity'; payload: StoredActivity }
type SlotAddedToActivityEvent = { type: 'SlotAddedToActivity'; payload: StoredActivity }
type RegistrationAddedEvent = { type: 'RegistrationAdded'; payload: StoredActivity }
type RegistrationUpdatedEvent = { type: 'RegistrationUpdated'; payload: StoredActivity }
type RegistrationCancelledEvent = { type: 'RegistrationCancelled'; payload: StoredActivity }
type ActivityDeletedEvent = { type: 'ActivityDeleted'; payload: { activityId: ActivityId } }
type SubCounterAddedEvent = { type: 'SubCounterAdded'; payload: EntryLog }
type SubCounterRemovedEvent = { type: 'SubCounterRemoved'; payload: EntryLog }
type EntriesRecordedEvent = { type: 'EntriesRecorded'; payload: EntryLog }
type SubCounterBatchUpdatedEvent = { type: 'SubCounterBatchUpdated'; payload: EntryLog }
type SubCounterBatchDeletedEvent = { type: 'SubCounterBatchDeleted'; payload: EntryLog }

type FestEvent =
  | ActivityCreatedEvent
  | ActivityNameUpdatedEvent
  | ActivityLocationUpdatedEvent
  | SlotUpdatedInActivityEvent
  | SlotRemovedFromActivityEvent
  | SlotAddedToActivityEvent
  | RegistrationAddedEvent
  | RegistrationUpdatedEvent
  | RegistrationCancelledEvent
  | ActivityDeletedEvent
  | SubCounterAddedEvent
  | SubCounterRemovedEvent
  | EntriesRecordedEvent
  | SubCounterBatchUpdatedEvent
  | SubCounterBatchDeletedEvent

function applyEvent(state: StoredState, event: FestEvent): StoredState {
  switch (event.type) {
    case 'ActivityCreated':
      return { ...state, activities: [...state.activities, event.payload] }

    case 'ActivityNameUpdated':
    case 'ActivityLocationUpdated':
    case 'SlotUpdatedInActivity':
    case 'SlotRemovedFromActivity':
    case 'SlotAddedToActivity':
    case 'RegistrationAdded':
    case 'RegistrationUpdated':
    case 'RegistrationCancelled':
      return {
        ...state,
        activities: state.activities.map((a) =>
          a.id === event.payload.id ? event.payload : a
        ),
      }

    case 'ActivityDeleted':
      return {
        ...state,
        activities: state.activities.filter(
          (a) => a.id !== event.payload.activityId
        ),
      }

    case 'SubCounterAdded':
    case 'SubCounterRemoved':
    case 'EntriesRecorded':
    case 'SubCounterBatchUpdated':
    case 'SubCounterBatchDeleted':
      return { ...state, entryLog: event.payload }

    default:
      return state
  }
}

/**
 * Joins the names registry and derives the waitlist ranks and the slot counts.
 * A name written in an old event is never read: only the registry feeds `personName`.
 */
function projectSlot(slot: StoredSlot, names: ReadonlyMap<string, string>): Slot {
  let waitlistCount = 0
  const registrations = (slot.registrations ?? []).map((r): Registration => {
    const waitlisted = r.waitlisted ?? false
    return {
      id: r.id,
      waitlisted,
      rank: waitlisted ? ++waitlistCount : null,
      promotedAt: r.promotedAt ?? null,
      personName: names.get(r.id) ?? null,
    }
  })
  return { ...slot, registrations, registeredCount: registrations.length - waitlistCount, waitlistCount }
}

/**
 * Projection for Fest module - rebuilds state from events
 */
export class FestProjection {
  readonly #store: EventStore

  constructor(eventStore: EventStore) {
    this.#store = eventStore
  }

  /**
   * Rebuild the current state by replaying the events since the last fest reset
   */
  rebuild(): FestState {
    const replayedEvents = this.#store.replayModuleSinceLastReset('fest')
    const events: FestEvent[] = replayedEvents.map((e) => ({
      type: e.type,
      payload: e.payload,
    })) as FestEvent[]
    const stored = events.reduce(applyEvent, { ...INITIAL_STATE })
    const names = this.#store.personNames()
    return {
      ...stored,
      activities: stored.activities.map((a) => ({ ...a, slots: (a.slots ?? []).map((slot) => projectSlot(slot, names)) })),
    }
  }
}
