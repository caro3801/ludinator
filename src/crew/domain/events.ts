import { VolunteerId, PostId, ScheduleId, SlotId, EditionId } from '../../shared/types'
import type { Presence } from './model/Presence'

interface VolunteerJSON {
  id: VolunteerId
  name: string
}

interface PostJSON {
  id: PostId
  name: string
  minVolunteers: number
  location?: string
  slots: { id: SlotId, postId: PostId, window: { day: string, startTime: string, endTime: string } }[]
}

interface ScheduleJSON {
  id: ScheduleId
  editionId: EditionId
  assignments: unknown[]
}

export class VolunteerCreated {
  readonly type = 'VolunteerCreated'
  readonly module = 'crew'
  readonly aggregateId: VolunteerId
  readonly payload: VolunteerJSON
  readonly occurredAt: string

  constructor({ volunteer, occurredAt = new Date().toISOString() }: { volunteer: VolunteerJSON; occurredAt?: string }) {
    this.aggregateId = volunteer.id
    this.payload = volunteer
    this.occurredAt = occurredAt
  }
}

export class VolunteerNameUpdated {
  readonly type = 'VolunteerNameUpdated'
  readonly module = 'crew'
  readonly aggregateId: VolunteerId
  readonly payload: VolunteerJSON
  readonly occurredAt: string

  constructor({ volunteer, occurredAt = new Date().toISOString() }: { volunteer: VolunteerJSON; occurredAt?: string }) {
    this.aggregateId = volunteer.id
    this.payload = volunteer
    this.occurredAt = occurredAt
  }
}

export class VolunteerDeleted {
  readonly type = 'VolunteerDeleted'
  readonly module = 'crew'
  readonly aggregateId: VolunteerId
  readonly payload: { volunteerId: VolunteerId }
  readonly occurredAt: string

  constructor({ volunteerId, occurredAt = new Date().toISOString() }: { volunteerId: VolunteerId; occurredAt?: string }) {
    this.aggregateId = volunteerId
    this.payload = { volunteerId }
    this.occurredAt = occurredAt
  }
}

export class PostCreated {
  readonly type = 'PostCreated'
  readonly module = 'crew'
  readonly aggregateId: PostId
  readonly payload: PostJSON
  readonly occurredAt: string

  constructor({ post, occurredAt = new Date().toISOString() }: { post: PostJSON; occurredAt?: string }) {
    this.aggregateId = post.id
    this.payload = post
    this.occurredAt = occurredAt
  }
}

export class PostNameUpdated {
  readonly type = 'PostNameUpdated'
  readonly module = 'crew'
  readonly aggregateId: PostId
  readonly payload: PostJSON
  readonly occurredAt: string

  constructor({ post, occurredAt = new Date().toISOString() }: { post: PostJSON; occurredAt?: string }) {
    this.aggregateId = post.id
    this.payload = post
    this.occurredAt = occurredAt
  }
}

export class PostLocationUpdated {
  readonly type = 'PostLocationUpdated'
  readonly module = 'crew'
  readonly aggregateId: PostId
  readonly payload: { postId: PostId; location: string }
  readonly occurredAt: string

  constructor({ postId, location, occurredAt = new Date().toISOString() }: { postId: PostId; location: string; occurredAt?: string }) {
    this.aggregateId = postId
    this.payload = { postId, location }
    this.occurredAt = occurredAt
  }
}

export class PostMinVolunteersUpdated {
  readonly type = 'PostMinVolunteersUpdated'
  readonly module = 'crew'
  readonly aggregateId: PostId
  readonly payload: { postId: PostId; minVolunteers: number }
  readonly occurredAt: string

  constructor({ postId, minVolunteers, occurredAt = new Date().toISOString() }: { postId: PostId; minVolunteers: number; occurredAt?: string }) {
    this.aggregateId = postId
    this.payload = { postId, minVolunteers }
    this.occurredAt = occurredAt
  }
}

export class PostDeleted {
  readonly type = 'PostDeleted'
  readonly module = 'crew'
  readonly aggregateId: PostId
  readonly payload: { postId: PostId }
  readonly occurredAt: string

  constructor({ postId, occurredAt = new Date().toISOString() }: { postId: PostId; occurredAt?: string }) {
    this.aggregateId = postId
    this.payload = { postId }
    this.occurredAt = occurredAt
  }
}

export class SlotAddedToPost {
  readonly type = 'SlotAddedToPost'
  readonly module = 'crew'
  readonly aggregateId: PostId
  readonly payload: PostJSON
  readonly occurredAt: string

  constructor({ post, occurredAt = new Date().toISOString() }: { post: PostJSON; occurredAt?: string }) {
    this.aggregateId = post.id
    this.payload = post
    this.occurredAt = occurredAt
  }
}

export class SlotRemovedFromPost {
  readonly type = 'SlotRemovedFromPost'
  readonly module = 'crew'
  readonly aggregateId: PostId
  readonly payload: { post: PostJSON; slotId: SlotId }
  readonly occurredAt: string

  constructor({ post, slotId, occurredAt = new Date().toISOString() }: { post: PostJSON; slotId: SlotId; occurredAt?: string }) {
    this.aggregateId = post.id
    this.payload = { post, slotId }
    this.occurredAt = occurredAt
  }
}

export class SlotUpdatedInPost {
  readonly type = 'SlotUpdatedInPost'
  readonly module = 'crew'
  readonly aggregateId: PostId
  readonly payload: PostJSON
  readonly occurredAt: string

  constructor({ post, occurredAt = new Date().toISOString() }: { post: PostJSON; occurredAt?: string }) {
    this.aggregateId = post.id
    this.payload = post
    this.occurredAt = occurredAt
  }
}

export class VolunteerAssigned {
  readonly type = 'VolunteerAssigned'
  readonly module = 'crew'
  readonly aggregateId: ScheduleId
  readonly payload: ScheduleJSON
  readonly occurredAt: string

  constructor({ schedule, occurredAt = new Date().toISOString() }: { schedule: ScheduleJSON; occurredAt?: string }) {
    this.aggregateId = schedule.id
    this.payload = schedule
    this.occurredAt = occurredAt
  }
}

export class VolunteerUnassigned {
  readonly type = 'VolunteerUnassigned'
  readonly module = 'crew'
  readonly aggregateId: ScheduleId
  readonly payload: ScheduleJSON
  readonly occurredAt: string

  constructor({ schedule, occurredAt = new Date().toISOString() }: { schedule: ScheduleJSON; occurredAt?: string }) {
    this.aggregateId = schedule.id
    this.payload = schedule
    this.occurredAt = occurredAt
  }
}

export class VolunteerMoved {
  readonly type = 'VolunteerMoved'
  readonly module = 'crew'
  readonly aggregateId: ScheduleId
  readonly payload: { volunteerId: VolunteerId; fromSlotId: SlotId; toSlotId: SlotId; schedule: ScheduleJSON }
  readonly occurredAt: string

  constructor({ volunteerId, fromSlotId, toSlotId, schedule, occurredAt = new Date().toISOString() }: { volunteerId: VolunteerId; fromSlotId: SlotId; toSlotId: SlotId; schedule: ScheduleJSON; occurredAt?: string }) {
    this.aggregateId = schedule.id
    this.payload = { volunteerId, fromSlotId, toSlotId, schedule }
    this.occurredAt = occurredAt
  }
}

export class SlotsCopiedToPost {
  readonly type = 'SlotsCopiedToPost'
  readonly module = 'crew'
  readonly aggregateId: PostId
  readonly payload: { sourcePost: PostJSON; targetPost: PostJSON; copiedSlotCount: number }
  readonly occurredAt: string

  constructor({ sourcePost, targetPost, copiedSlotCount, occurredAt = new Date().toISOString() }: { sourcePost: PostJSON; targetPost: PostJSON; copiedSlotCount: number; occurredAt?: string }) {
    this.aggregateId = targetPost.id
    this.payload = { sourcePost, targetPost, copiedSlotCount }
    this.occurredAt = occurredAt
  }
}

interface AccountLinkedPayload {
  accountId: string
  volunteerId: VolunteerId
  /** Present only when the volunteer was created by this link: creation and link are one event. */
  newVolunteer?: VolunteerJSON
}

export class AccountLinked {
  readonly type = 'AccountLinked'
  readonly module = 'crew'
  readonly aggregateId: string
  readonly payload: AccountLinkedPayload
  readonly occurredAt: string

  constructor({ accountId, volunteerId, newVolunteer, occurredAt = new Date().toISOString() }: AccountLinkedPayload & { occurredAt?: string }) {
    this.aggregateId = accountId
    this.payload = newVolunteer ? { accountId, volunteerId, newVolunteer } : { accountId, volunteerId }
    this.occurredAt = occurredAt
  }
}

export class AccountUnlinked {
  readonly type = 'AccountUnlinked'
  readonly module = 'crew'
  readonly aggregateId: string
  readonly payload: { accountId: string }
  readonly occurredAt: string

  constructor({ accountId, occurredAt = new Date().toISOString() }: { accountId: string; occurredAt?: string }) {
    this.aggregateId = accountId
    this.payload = { accountId }
    this.occurredAt = occurredAt
  }
}

export class VolunteerPresenceSet {
  readonly type = 'VolunteerPresenceSet'
  readonly module = 'crew'
  readonly aggregateId: VolunteerId
  readonly payload: { volunteerId: VolunteerId; day: string; presence: Presence }
  readonly occurredAt: string

  constructor({ volunteerId, day, presence, occurredAt = new Date().toISOString() }: { volunteerId: VolunteerId; day: string; presence: Presence; occurredAt?: string }) {
    this.aggregateId = volunteerId
    this.payload = { volunteerId, day, presence }
    this.occurredAt = occurredAt
  }
}

export class EditionDaysSet {
  readonly type = 'EditionDaysSet'
  readonly module = 'crew'
  readonly aggregateId = null
  readonly payload: { dates: string[] }
  readonly occurredAt: string

  constructor({ dates, occurredAt = new Date().toISOString() }: { dates: string[]; occurredAt?: string }) {
    this.payload = { dates: [...dates] }
    this.occurredAt = occurredAt
  }
}
