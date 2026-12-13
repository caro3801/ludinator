import { CreateVolunteer } from '../../crew/application/usecases/CreateVolunteer'
import { UpdateVolunteerName } from '../../crew/application/usecases/UpdateVolunteerName'
import { DeleteVolunteer } from '../../crew/application/usecases/DeleteVolunteer'
import { CreatePost } from '../../crew/application/usecases/CreatePost'
import { UpdatePostName } from '../../crew/application/usecases/UpdatePostName'
import { UpdatePostLocation } from '../../crew/application/usecases/UpdatePostLocation'
import { UpdatePostMinVolunteers } from '../../crew/application/usecases/UpdatePostMinVolunteers'
import { DeletePost } from '../../crew/application/usecases/DeletePost'
import { AddSlotToPost } from '../../crew/application/usecases/AddSlotToPost'
import { RemoveSlotFromPost } from '../../crew/application/usecases/RemoveSlotFromPost'
import { UpdateSlotInPost } from '../../crew/application/usecases/UpdateSlotInPost'
import { AssignVolunteer } from '../../crew/application/usecases/AssignVolunteer'
import { UnassignVolunteer } from '../../crew/application/usecases/UnassignVolunteer'
import { CopySlotsToPost } from '../../crew/application/usecases/CopySlotsToPost'
import { LinkAccount } from '../../crew/application/usecases/LinkAccount'
import { UnlinkAccount } from '../../crew/application/usecases/UnlinkAccount'
import { SetVolunteerPresence } from '../../crew/application/usecases/SetVolunteerPresence'
import { TakeSlot } from '../../crew/application/usecases/TakeSlot'
import { LeaveSlot } from '../../crew/application/usecases/LeaveSlot'
import { MoveToSlot } from '../../crew/application/usecases/MoveToSlot'
import { SetEditionDays } from '../../crew/application/usecases/SetEditionDays'
import { linkedVolunteerId } from '../../crew/domain/accounts/suggestVolunteer'
import { windowsOfPosts } from '../../crew/domain/model/overlap'
import { ForbiddenError } from '../../crew/domain/errors/ForbiddenError'
import type { Presence } from '../../crew/domain/model/Presence'
import type { AccountLink } from '../../crew/domain/accounts/AccountLink'
import { validateCrewPayload } from './crewPayloads'
import { CrewProjection } from './CrewProjection'
import { CURRENT_EDITION } from '../../shared/edition'
import { VolunteerId, PostId, CrewSlotId, EditionId, ScheduleId } from '../../shared/types'
import { ValidationError } from '../../crew/domain/errors/ValidationError'
import type { Actor } from '../auth/domain/Actor'

const EDITION_ID: EditionId = CURRENT_EDITION.id

interface Volunteer {
  id: VolunteerId
  name: string
}

interface TimeWindow {
  day: string
  startTime: string
  endTime: string
}

interface CrewSlot {
  id: CrewSlotId
  postId: PostId
  window: TimeWindow
}

interface Post {
  id: PostId
  name: string
  minVolunteers: number
  slots: CrewSlot[]
}

interface Assignment {
  id: string
  volunteerId: VolunteerId
  slotId: CrewSlotId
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
  accountLinks: AccountLink[]
  presences: Record<VolunteerId, Record<string, Presence>>
  editionDays: string[]
}

type CrewDomainEvent = {
  type: string
  module: string
  aggregateId: string | null
  payload: unknown
  occurredAt: string
}

type CreateVolunteerPayload = { name: string }
type UpdateVolunteerNamePayload = { volunteerId: VolunteerId; name: string }
type DeleteVolunteerPayload = { volunteerId: VolunteerId }
type CreatePostPayload = { name: string; minVolunteers: number }
type UpdatePostNamePayload = { postId: PostId; name: string }
type UpdatePostLocationPayload = { postId: PostId; location: string }
type UpdatePostMinVolunteersPayload = { postId: PostId; minVolunteers: number }
type DeletePostPayload = { postId: PostId }
type AddSlotToPostPayload = { postId: PostId; day: string; startTime: string; endTime: string }
type RemoveSlotFromPostPayload = { postId: PostId; slotId: CrewSlotId }
type UpdateSlotInPostPayload = { postId: PostId; slotId: CrewSlotId; day: string; startTime: string; endTime: string }
type AssignVolunteerPayload = { volunteerId: VolunteerId; slotId: CrewSlotId }
type UnassignVolunteerPayload = { assignmentId: string }
type CopySlotsToPostPayload = { sourcePostId: PostId; targetPostId: PostId }
type LinkAccountPayload = { accountId: string; accountName: string; volunteerId?: VolunteerId }
type UnlinkAccountPayload = { accountId: string }
type SetEditionDaysPayload = { dates: string[] }
type TakeSlotPayload = { slotId: CrewSlotId }
type LeaveSlotPayload = { slotId: CrewSlotId }
type MoveToSlotPayload = { fromSlotId: CrewSlotId; toSlotId: CrewSlotId }
type SetVolunteerPresencePayload = { volunteerId: VolunteerId; day: string; presence: Presence }

/**
 * Handles commands for the Crew module
 */
/** Every action this handler accepts; PERMISSIONS must list each one. */
export const CREW_ACTIONS = [
  'CreateVolunteer',
  'UpdateVolunteerName',
  'DeleteVolunteer',
  'CreatePost',
  'UpdatePostName',
  'UpdatePostLocation',
  'UpdatePostMinVolunteers',
  'DeletePost',
  'AddSlotToPost',
  'RemoveSlotFromPost',
  'UpdateSlotInPost',
  'AssignVolunteer',
  'UnassignVolunteer',
  'CopySlotsToPost',
  'LinkAccount',
  'UnlinkAccount',
  'SetVolunteerPresence',
  'TakeSlot',
  'LeaveSlot',
  'MoveToSlot',
  'SetEditionDays',
] as const

export class CrewCommandHandler {
  readonly #projection: CrewProjection

  readonly #fest: { slotDays(): readonly string[] }

  constructor(projection: CrewProjection, fest: { slotDays(): readonly string[] }) {
    this.#projection = projection
    this.#fest = fest
  }

  /** The volunteer linked to the connected account; ForbiddenError when there is none (admins included). */
  #ownVolunteerId(state: CrewState, actor: Actor): VolunteerId {
    const id = linkedVolunteerId(state.accountLinks, actor.id)
    if (id === null) throw new ForbiddenError()
    return id
  }

  /** The volunteer linked to the connected account; ForbiddenError without a link or when it points to no volunteer. */
  #ownVolunteer(state: CrewState, actor: Actor): Volunteer {
    const id = this.#ownVolunteerId(state, actor)
    const volunteer = state.volunteers.find((v) => v.id === id)
    if (!volunteer) throw new ForbiddenError()
    return volunteer
  }

  /** The slot with this id and the post that owns it; `Slot not found: <id>` otherwise. */
  #findSlot(state: CrewState, slotId: string): { post: Post; slot: CrewSlot } {
    for (const post of state.posts) {
      const slot = post.slots.find((s) => s.id === slotId)
      if (slot) return { post, slot }
    }
    throw new Error(`Slot not found: ${slotId}`)
  }

  /**
   * Execute a command and return the domain event
   */
  async execute(action: string, payload: unknown, actor: Actor): Promise<CrewDomainEvent> {
    validateCrewPayload(action, payload)
    const state = this.#projection.rebuild() as CrewState

    // Simple in-memory repository implementations based on current state
    const volunteerRepo = {
      findAll: async (): Promise<{ id: VolunteerId; name: string }[]> => state.volunteers,
      findById: async (id: VolunteerId): Promise<{ id: VolunteerId; name: string } | null> => {
        return state.volunteers.find(v => v.id === id) ?? null
      },
      save: async (_volunteer: unknown): Promise<void> => {},
      delete: async (_id: VolunteerId): Promise<void> => {},
    }

    switch (action) {
      case 'CreateVolunteer':
        return await new CreateVolunteer(volunteerRepo as any).execute(payload as CreateVolunteerPayload)

      case 'UpdateVolunteerName': {
        const p = payload as UpdateVolunteerNamePayload
        const volunteer = state.volunteers.find((v) => v.id === p.volunteerId)
        if (!volunteer) throw new Error(`Volunteer not found: ${p.volunteerId}`)
        return new UpdateVolunteerName().execute({ volunteer, name: p.name })
      }

      case 'DeleteVolunteer':
        return new DeleteVolunteer().execute(payload as DeleteVolunteerPayload)

      case 'CreatePost':
        return new CreatePost().execute(payload as CreatePostPayload)

      case 'UpdatePostName': {
        const p = payload as UpdatePostNamePayload
        const post = state.posts.find((p2) => p2.id === p.postId)
        if (!post) throw new Error(`Post not found: ${p.postId}`)
        return new UpdatePostName().execute({ post, name: p.name })
      }

      case 'UpdatePostLocation': {
        const p = payload as UpdatePostLocationPayload
        const post = state.posts.find((p2) => p2.id === p.postId)
        if (!post) throw new Error(`Post not found: ${p.postId}`)
        return new UpdatePostLocation().execute({ post, location: p.location })
      }

      case 'UpdatePostMinVolunteers': {
        const p = payload as UpdatePostMinVolunteersPayload
        const post = state.posts.find((p2) => p2.id === p.postId)
        if (!post) throw new Error(`Post not found: ${p.postId}`)
        return new UpdatePostMinVolunteers().execute({ post, minVolunteers: p.minVolunteers })
      }

      case 'DeletePost':
        return new DeletePost().execute(payload as DeletePostPayload)

      case 'AddSlotToPost': {
        const p = payload as AddSlotToPostPayload
        const post = state.posts.find((p2) => p2.id === p.postId)
        if (!post) throw new Error(`Post not found: ${p.postId}`)
        return new AddSlotToPost().execute({ post, day: p.day, startTime: p.startTime, endTime: p.endTime, editionDays: state.editionDays })
      }

      case 'RemoveSlotFromPost': {
        const p = payload as RemoveSlotFromPostPayload
        const post = state.posts.find((p2) => p2.id === p.postId)
        if (!post) throw new Error(`Post not found: ${p.postId}`)
        return new RemoveSlotFromPost().execute({ post, slotId: p.slotId })
      }

      case 'UpdateSlotInPost': {
        const p = payload as UpdateSlotInPostPayload
        const post = state.posts.find((p2) => p2.id === p.postId)
        if (!post) throw new Error(`Post not found: ${p.postId}`)
        return new UpdateSlotInPost().execute({ post, slotId: p.slotId, day: p.day, startTime: p.startTime, endTime: p.endTime, schedule: state.schedule, posts: state.posts, editionDays: state.editionDays })
      }

      case 'AssignVolunteer': {
        const p = payload as AssignVolunteerPayload
        const volunteer = state.volunteers.find((v) => v.id === p.volunteerId)
        if (!volunteer) throw new Error(`Volunteer not found: ${p.volunteerId}`)
        const { post, slot: found } = this.#findSlot(state, p.slotId)
        const slot = { id: found.id, postId: post.id, window: found.window }
        return new AssignVolunteer().execute({ volunteer, slot, schedule: state.schedule, editionId: EDITION_ID, posts: state.posts })
      }

      case 'UnassignVolunteer': {
        const p = payload as UnassignVolunteerPayload
        if (!state.schedule) throw new Error('No schedule found')
        return new UnassignVolunteer().execute({ schedule: state.schedule, assignmentId: p.assignmentId })
      }

      case 'TakeSlot': {
        const p = payload as TakeSlotPayload
        const volunteer = this.#ownVolunteer(state, actor)
        const { post, slot } = this.#findSlot(state, p.slotId)
        return new TakeSlot().execute({
          volunteer, slot: { id: slot.id, window: slot.window }, post: { minVolunteers: post.minVolunteers },
          schedule: state.schedule, windows: windowsOfPosts(state.posts), editionId: EDITION_ID,
        })
      }

      case 'LeaveSlot': {
        const p = payload as LeaveSlotPayload
        const volunteerId = this.#ownVolunteerId(state, actor)
        if (!state.schedule) throw new ValidationError('not assigned')
        return new LeaveSlot().execute({ volunteerId, slotId: p.slotId, schedule: state.schedule })
      }

      case 'MoveToSlot': {
        const p = payload as MoveToSlotPayload
        const volunteer = this.#ownVolunteer(state, actor)
        if (!state.schedule) throw new ValidationError('not assigned')
        const { post, slot } = this.#findSlot(state, p.toSlotId)
        return new MoveToSlot().execute({
          volunteer, fromSlotId: p.fromSlotId, toSlot: { id: slot.id, window: slot.window }, toPost: { minVolunteers: post.minVolunteers },
          schedule: state.schedule, windows: windowsOfPosts(state.posts), editionId: EDITION_ID,
        })
      }

      case 'CopySlotsToPost': {
        const p = payload as CopySlotsToPostPayload
        const sourcePost = state.posts.find((post) => post.id === p.sourcePostId)
        const targetPost = state.posts.find((post) => post.id === p.targetPostId)
        if (!sourcePost) throw new Error(`Source post not found: ${p.sourcePostId}`)
        if (!targetPost) throw new Error(`Target post not found: ${p.targetPostId}`)
        return new CopySlotsToPost().execute({ sourcePost, targetPost, editionDays: state.editionDays })
      }

      case 'LinkAccount': {
        const p = payload as LinkAccountPayload
        return new LinkAccount().execute({
          accountId: p.accountId, accountName: p.accountName, volunteerId: p.volunteerId,
          volunteers: state.volunteers, accountLinks: state.accountLinks,
        })
      }

      case 'UnlinkAccount': {
        const p = payload as UnlinkAccountPayload
        return new UnlinkAccount().execute({ accountId: p.accountId, accountLinks: state.accountLinks })
      }

      case 'SetVolunteerPresence': {
        const p = payload as SetVolunteerPresencePayload
        if (actor.role !== 'admin' && p.volunteerId !== this.#ownVolunteerId(state, actor)) throw new ForbiddenError()
        return new SetVolunteerPresence().execute({ volunteerId: p.volunteerId, day: p.day, presence: p.presence, volunteers: state.volunteers })
      }

      case 'SetEditionDays': {
        const p = payload as SetEditionDaysPayload
        return new SetEditionDays().execute({ dates: p.dates, posts: state.posts, currentDates: state.editionDays, otherSlotDays: this.#fest.slotDays() })
      }

      default:
        throw new Error(`Unknown action: ${action}`)
    }
  }
}
