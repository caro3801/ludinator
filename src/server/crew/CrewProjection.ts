import { EventStore } from '../EventStore'
import { VolunteerId, PostId, ScheduleId, SlotId, EditionId } from '../../shared/types'
import type { Presence } from '../../crew/domain/model/Presence'
import type { AccountLink } from '../../crew/domain/accounts/AccountLink'

interface Volunteer {
  id: VolunteerId
  name: string
}

interface TimeWindow {
  day: string
  startTime: string
  endTime: string
}

interface Slot {
  id: SlotId
  postId: PostId
  window: TimeWindow
}

interface Post {
  id: PostId
  name: string
  minVolunteers: number
  /** Absent from old logs: replays as ''. */
  location: string
  slots: Slot[]
}

interface Assignment {
  id: string
  volunteerId: VolunteerId
  slotId: SlotId
}

interface Schedule {
  id: ScheduleId
  editionId: EditionId
  assignments: Assignment[]
}

interface CrewState {
  volunteers: Volunteer[]
  posts: Post[]
  schedule: Schedule | null
  /** Only { accountId, volunteerId } pairs: no account data is broadcast. */
  accountLinks: AccountLink[]
  /** Per volunteer, per lowercase day; a missing day means present all day. */
  presences: Record<VolunteerId, Record<string, Presence>>
  /** Configured festival dates (ISO, sorted); [] when none, as in old logs. */
  editionDays: string[]
}

const INITIAL_STATE: CrewState = { volunteers: [], posts: [], schedule: null, accountLinks: [], presences: {}, editionDays: [] }

/** A post as carried by events: logs written before the location existed have none. */
type LegacyPost = Omit<Post, 'location'> & { location?: string }

function withLocation(p: LegacyPost): Post {
  return { ...p, location: p.location ?? '' }
}

// Event payload types for type-safe event handling
type VolunteerCreatedEvent = { type: 'VolunteerCreated'; payload: Volunteer }
type VolunteerNameUpdatedEvent = { type: 'VolunteerNameUpdated'; payload: Volunteer }
type VolunteerDeletedEvent = { type: 'VolunteerDeleted'; payload: { volunteerId: VolunteerId } }
type PostCreatedEvent = { type: 'PostCreated'; payload: LegacyPost }
type PostLocationUpdatedEvent = { type: 'PostLocationUpdated'; payload: { postId: PostId; location: string } }
type PostMinVolunteersUpdatedEvent = { type: 'PostMinVolunteersUpdated'; payload: { postId: PostId; minVolunteers: number } }
type PostNameUpdatedEvent = { type: 'PostNameUpdated'; payload: LegacyPost }
type SlotAddedToPostEvent = { type: 'SlotAddedToPost'; payload: LegacyPost }
type SlotUpdatedInPostEvent = { type: 'SlotUpdatedInPost'; payload: LegacyPost }
type PostDeletedEvent = { type: 'PostDeleted'; payload: { postId: PostId } }
type SlotRemovedFromPostEvent = { type: 'SlotRemovedFromPost'; payload: { post: LegacyPost; slotId: SlotId } }
type VolunteerAssignedEvent = { type: 'VolunteerAssigned'; payload: Schedule }
type VolunteerUnassignedEvent = { type: 'VolunteerUnassigned'; payload: Schedule }
type VolunteerMovedEvent = { type: 'VolunteerMoved'; payload: { volunteerId: VolunteerId; fromSlotId: SlotId; toSlotId: SlotId; schedule: Schedule } }

type SlotsCopiedToPostEvent = { type: 'SlotsCopiedToPost'; payload: { sourcePost: LegacyPost; targetPost: LegacyPost; copiedSlotCount: number } }
type AccountLinkedEvent = { type: 'AccountLinked'; payload: { accountId: string; volunteerId: VolunteerId; newVolunteer?: Volunteer } }
type AccountUnlinkedEvent = { type: 'AccountUnlinked'; payload: { accountId: string } }

type VolunteerPresenceSetEvent = { type: 'VolunteerPresenceSet'; payload: { volunteerId: VolunteerId; day: string; presence: Presence } }
type EditionDaysSetEvent = { type: 'EditionDaysSet'; payload: { dates: string[] } }

type CrewEvent =
  | VolunteerCreatedEvent
  | VolunteerNameUpdatedEvent
  | VolunteerDeletedEvent
  | PostCreatedEvent
  | PostNameUpdatedEvent
  | PostLocationUpdatedEvent
  | PostMinVolunteersUpdatedEvent
  | SlotAddedToPostEvent
  | SlotUpdatedInPostEvent
  | PostDeletedEvent
  | SlotRemovedFromPostEvent
  | VolunteerAssignedEvent
  | VolunteerUnassignedEvent
  | VolunteerMovedEvent
  | SlotsCopiedToPostEvent
  | AccountLinkedEvent
  | AccountUnlinkedEvent
  | VolunteerPresenceSetEvent
  | EditionDaysSetEvent

function applyEvent(state: CrewState, event: CrewEvent): CrewState {
  switch (event.type) {
    case 'VolunteerCreated':
      return { ...state, volunteers: [...state.volunteers, event.payload] }

    case 'VolunteerNameUpdated':
      return {
        ...state,
        volunteers: state.volunteers.map((v) =>
          v.id === event.payload.id ? event.payload : v
        ),
      }

    case 'VolunteerDeleted':
      return {
        ...state,
        volunteers: state.volunteers.filter(
          (v) => v.id !== event.payload.volunteerId
        ),
        schedule: state.schedule
          ? {
              ...state.schedule,
              assignments: state.schedule.assignments.filter(
                (a) => a.volunteerId !== event.payload.volunteerId
              ),
            }
          : null,
        accountLinks: state.accountLinks.filter(
          (l) => l.volunteerId !== event.payload.volunteerId
        ),
        presences: Object.fromEntries(
          Object.entries(state.presences).filter(([id]) => id !== event.payload.volunteerId)
        ),
      }

    case 'PostCreated':
      return { ...state, posts: [...state.posts, withLocation(event.payload)] }

    case 'PostNameUpdated':
    case 'SlotAddedToPost':
    case 'SlotUpdatedInPost':
      return {
        ...state,
        posts: state.posts.map((p) =>
          p.id === event.payload.id ? withLocation(event.payload) : p
        ),
      }

    case 'PostLocationUpdated':
      return {
        ...state,
        posts: state.posts.map((p) =>
          p.id === event.payload.postId ? { ...p, location: event.payload.location } : p
        ),
      }

    case 'PostMinVolunteersUpdated':
      return {
        ...state,
        posts: state.posts.map((p) =>
          p.id === event.payload.postId ? { ...p, minVolunteers: event.payload.minVolunteers } : p
        ),
      }

    case 'PostDeleted': {
      const post = state.posts.find((p) => p.id === event.payload.postId)
      const slotIds = post ? post.slots.map((s) => s.id) : []
      return {
        ...state,
        posts: state.posts.filter((p) => p.id !== event.payload.postId),
        schedule: state.schedule
          ? {
              ...state.schedule,
              assignments: state.schedule.assignments.filter(
                (a) => !slotIds.includes(a.slotId)
              ),
            }
          : null,
      }
    }

    case 'SlotRemovedFromPost':
      return {
        ...state,
        posts: state.posts.map((p) =>
          p.id === event.payload.post.id ? withLocation(event.payload.post) : p
        ),
        schedule: state.schedule
          ? {
              ...state.schedule,
              assignments: state.schedule.assignments.filter(
                (a) => a.slotId !== event.payload.slotId
              ),
            }
          : null,
      }

    case 'VolunteerAssigned':
    case 'VolunteerUnassigned':
      return { ...state, schedule: event.payload }

    case 'VolunteerMoved':
      return { ...state, schedule: event.payload.schedule }

    case 'SlotsCopiedToPost':
      return {
        ...state,
        posts: state.posts.map((p) =>
          p.id === event.payload.targetPost.id ? withLocation(event.payload.targetPost) :
          p.id === event.payload.sourcePost.id ? withLocation(event.payload.sourcePost) : p
        ),
      }

    case 'AccountLinked': {
      const { accountId, volunteerId, newVolunteer } = event.payload
      return {
        ...state,
        volunteers: newVolunteer ? [...state.volunteers, newVolunteer] : state.volunteers,
        accountLinks: [
          ...state.accountLinks.filter((l) => l.accountId !== accountId),
          { accountId, volunteerId },
        ],
      }
    }

    case 'AccountUnlinked':
      return {
        ...state,
        accountLinks: state.accountLinks.filter((l) => l.accountId !== event.payload.accountId),
      }

    case 'VolunteerPresenceSet': {
      const { volunteerId, day, presence } = event.payload
      return {
        ...state,
        presences: { ...state.presences, [volunteerId]: { ...state.presences[volunteerId], [day]: presence } },
      }
    }

    case 'EditionDaysSet':
      return { ...state, editionDays: event.payload.dates }

    default:
      return state
  }
}

/**
 * Projection for Crew module - rebuilds state from events
 */
export class CrewProjection {
  readonly #store: EventStore

  constructor(eventStore: EventStore) {
    this.#store = eventStore
  }

  /**
   * Rebuild the current state by replaying the events since the last crew reset
   */
  rebuild(): CrewState {
    const replayedEvents = this.#store.replayModuleSinceLastReset('crew')
    const events: CrewEvent[] = replayedEvents.map((e) => ({
      type: e.type,
      payload: e.payload,
    })) as CrewEvent[]
    return events.reduce(applyEvent, { ...INITIAL_STATE })
  }
}
