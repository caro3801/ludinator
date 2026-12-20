import { describe, it, expect, beforeEach } from 'vitest'
import { CrewCommandHandler } from './CrewCommandHandler'
import { CrewProjection } from './CrewProjection'
import { EventStore } from '../EventStore'
import { CURRENT_EDITION } from '../../shared/edition'
import { ValidationError } from '../../crew/domain/errors/ValidationError'
import { ConflictError } from '../../crew/domain/errors/ConflictError'
import { BadRequestError } from '../BadRequestError'
import type { Actor } from '../auth/domain/Actor'

const ADMIN: Actor = { id: 'admin-1', role: 'admin' }

describe('CrewCommandHandler', () => {
  let store: EventStore
  let projection: CrewProjection
  let handler: CrewCommandHandler
  let festSlotDays: string[]

  beforeEach(() => {
    store = new EventStore(':memory:')
    projection = new CrewProjection(store)
    festSlotDays = []
    handler = new CrewCommandHandler(projection, { slotDays: () => festSlotDays })
    // Slots only sit on festival days: 2026-07-04 is a samedi.
    store.append({ id: 'days', module: 'crew', type: 'EditionDaysSet', aggregateId: null, payload: { dates: ['2026-07-04'] }, occurredAt: '2024-01-01T00:00:00.000Z' })
  })

  it('CreateVolunteer returns VolunteerCreated', async () => {
    const event = await handler.execute('CreateVolunteer', { name: 'Alice' }, ADMIN)
    expect(event.type).toBe('VolunteerCreated')
    expect((event.payload as { name: string }).name).toBe('Alice')
  })

  it('UpdateVolunteerName throws when volunteer not found', async () => {
    await expect(handler.execute('UpdateVolunteerName', { volunteerId: 'x', name: 'Bob' }, ADMIN))
      .rejects.toThrow('Volunteer not found')
  })

  describe('volunteer names: homonyms and length', () => {
    const TOO_LONG = 'Nom trop long (100 caractères maximum).'
    const seed = async (name: string, id: string): Promise<string> => {
      const event = await handler.execute('CreateVolunteer', { name }, ADMIN)
      store.append({ ...event, id })
      return (event.payload as { id: string }).id
    }

    it('CreateVolunteer refuses a homonym written with another case or accents', async () => {
      await seed('Léa Martin', 'n1')
      await expect(handler.execute('CreateVolunteer', { name: 'LEA martin' }, ADMIN))
        .rejects.toThrow('Un bénévole avec le nom "LEA martin" existe déjà.')
    })

    it("UpdateVolunteerName refuses another volunteer's name but lets a volunteer change its own case", async () => {
      const lea = await seed('Léa Martin', 'n1')
      const paul = await seed('Paul Durand', 'n2')
      await expect(handler.execute('UpdateVolunteerName', { volunteerId: paul, name: 'lea martin' }, ADMIN))
        .rejects.toThrow('existe déjà')
      const event = await handler.execute('UpdateVolunteerName', { volunteerId: lea, name: 'LÉA MARTIN' }, ADMIN)
      expect(event.payload).toEqual({ id: lea, name: 'LÉA MARTIN' })
    })

    it('LinkAccount without volunteerId refuses a homonym', async () => {
      await seed('Léa Martin', 'n1')
      await expect(handler.execute('LinkAccount', { accountId: 'kc-1', accountName: 'lea MARTIN' }, ADMIN))
        .rejects.toThrow('existe déjà')
    })

    it('accepts 100 characters, refuses 101, collapses runs of spaces', async () => {
      const ok = await handler.execute('CreateVolunteer', { name: 'a'.repeat(100) }, ADMIN)
      expect((ok.payload as { name: string }).name).toHaveLength(100)
      await expect(handler.execute('CreateVolunteer', { name: 'b'.repeat(101) }, ADMIN)).rejects.toThrow(TOO_LONG)
      const spaced = await handler.execute('CreateVolunteer', { name: '  Noé    Petit ' }, ADMIN)
      expect((spaced.payload as { name: string }).name).toBe('Noé Petit')
    })

    it('an old event with a long name still replays, and that volunteer can be assigned and renamed', async () => {
      const long = 'x'.repeat(150)
      store.append({ id: 'old', module: 'crew', type: 'VolunteerCreated', aggregateId: 'v-old', payload: { id: 'v-old', name: long }, occurredAt: '2024-01-01T10:00:00.000Z' })
      expect(projection.rebuild().volunteers).toEqual([{ id: 'v-old', name: long }])

      const post = await handler.execute('CreatePost', { name: 'Bar', minVolunteers: 1 }, ADMIN)
      store.append({ ...post, id: 'p' })
      const postId = (post.payload as { id: string }).id
      const slotAdded = await handler.execute('AddSlotToPost', { postId, day: 'samedi', startTime: '09:00', endTime: '12:00' }, ADMIN)
      store.append({ ...slotAdded, id: 's' })
      const slotId = (slotAdded.payload as { slots: { id: string }[] }).slots[0].id
      const assigned = await handler.execute('AssignVolunteer', { volunteerId: 'v-old', slotId }, ADMIN)
      expect(assigned.type).toBe('VolunteerAssigned')

      const renamed = await handler.execute('UpdateVolunteerName', { volunteerId: 'v-old', name: 'Court' }, ADMIN)
      expect(renamed.payload).toEqual({ id: 'v-old', name: 'Court' })
    })
  })

  it('CreatePost returns PostCreated', async () => {
    const event = await handler.execute('CreatePost', { name: 'Accueil', minVolunteers: 2 }, ADMIN)
    expect(event.type).toBe('PostCreated')
    expect((event.payload as { name: string }).name).toBe('Accueil')
  })

  it('AddSlotToPost throws when post not found', async () => {
    await expect(handler.execute('AddSlotToPost', { postId: 'x', day: 'samedi', startTime: '09:00', endTime: '12:00' }, ADMIN))
      .rejects.toThrow('Post not found')
  })

  describe('slot input validation (new input strict, old log lenient)', () => {
    const seedLegacyPost = () => {
      const badSlot = { id: 's-old', postId: 'p-old', window: { day: '', startTime: '', endTime: '' } }
      store.append({ id: 'e1', module: 'crew', type: 'PostCreated', aggregateId: 'p-old', payload: { id: 'p-old', name: 'Bar', minVolunteers: 1, slots: [] }, occurredAt: '2024-01-01T10:00:00.000Z' })
      store.append({ id: 'e2', module: 'crew', type: 'SlotAddedToPost', aggregateId: 'p-old', payload: { id: 'p-old', name: 'Bar', minVolunteers: 1, slots: [badSlot] }, occurredAt: '2024-01-01T10:00:01.000Z' })
    }

    it.each([
      { day: '', startTime: '09:00', endTime: '12:00' },
      { day: 'samedi', startTime: '', endTime: '12:00' },
      { day: 'samedi', startTime: '09:00', endTime: '25:00' },
    ])('AddSlotToPost refuses %j with a ValidationError', async input => {
      const postEvent = await handler.execute('CreatePost', { name: 'Accueil', minVolunteers: 1 }, ADMIN)
      store.append({ ...postEvent, id: 'p', occurredAt: new Date().toISOString() })
      const postId = projection.rebuild().posts[0].id
      await expect(handler.execute('AddSlotToPost', { postId, ...input }, ADMIN)).rejects.toBeInstanceOf(ValidationError)
    })

    it('an old log holding a malformed slot still replays and accepts new valid slots', async () => {
      seedLegacyPost()
      expect(projection.rebuild().posts[0].slots).toHaveLength(1)
      const event = await handler.execute('AddSlotToPost', { postId: 'p-old', day: 'samedi', startTime: '09:00', endTime: '12:00' }, ADMIN)
      expect((event.payload as { slots: unknown[] }).slots).toHaveLength(2)
    })

    it('assigning to a valid slot works next to an old malformed slot', async () => {
      seedLegacyPost()
      const slotEvent = await handler.execute('AddSlotToPost', { postId: 'p-old', day: 'samedi', startTime: '09:00', endTime: '12:00' }, ADMIN)
      store.append({ ...slotEvent, id: 'e3', occurredAt: '2024-01-01T10:00:02.000Z' })
      const volEvent = await handler.execute('CreateVolunteer', { name: 'Alice' }, ADMIN)
      store.append({ ...volEvent, id: 'e4', occurredAt: '2024-01-01T10:00:03.000Z' })
      const state = projection.rebuild()
      const slotId = state.posts[0].slots.find(s => s.id !== 's-old')!.id
      const event = await handler.execute('AssignVolunteer', { volunteerId: state.volunteers[0].id, slotId }, ADMIN)
      expect(event.type).toBe('VolunteerAssigned')
    })
  })

  it('AssignVolunteer throws when volunteer not found', async () => {
    await expect(handler.execute('AssignVolunteer', { volunteerId: 'x', slotId: 'y' }, ADMIN))
      .rejects.toThrow('Volunteer not found')
  })

  it('AssignVolunteer throws when slot not found', async () => {
    const created = await handler.execute('CreateVolunteer', { name: 'Alice' }, ADMIN)
    store.append({ ...created, id: '1', occurredAt: new Date().toISOString() })
    const volunteerId = projection.rebuild().volunteers[0].id
    await expect(handler.execute('AssignVolunteer', { volunteerId, slotId: 'unknown' }, ADMIN))
      .rejects.toThrow('Slot not found')
  })

  it('full flow: create post, add slot, create volunteer, assign', async () => {
    const postEvent = await handler.execute('CreatePost', { name: 'Accueil', minVolunteers: 2 }, ADMIN)
    store.append({ ...postEvent, id: '1', occurredAt: new Date().toISOString() })

    const state1 = projection.rebuild()
    const slotEvent = await handler.execute('AddSlotToPost', {
      postId: state1.posts[0].id,
      day: 'samedi', startTime: '09:00', endTime: '12:00',
    }, ADMIN)
    store.append({ ...slotEvent, id: '2', occurredAt: new Date().toISOString() })

    const volEvent = await handler.execute('CreateVolunteer', { name: 'Alice' }, ADMIN)
    store.append({ ...volEvent, id: '3', occurredAt: new Date().toISOString() })

    const state = projection.rebuild()
    const volunteerId = state.volunteers[0].id
    const slotId = state.posts[0].slots[0].id

    const assignEvent = await handler.execute('AssignVolunteer', { volunteerId, slotId }, ADMIN)
    expect(assignEvent.type).toBe('VolunteerAssigned')
    expect((assignEvent.payload as { assignments: unknown[] }).assignments).toHaveLength(1)
  })

  it('AssignVolunteer on an empty state creates the schedule for the current edition', async () => {
    const postEvent = await handler.execute('CreatePost', { name: 'Accueil', minVolunteers: 1 }, ADMIN)
    store.append({ ...postEvent, id: '1', occurredAt: new Date().toISOString() })
    const slotEvent = await handler.execute('AddSlotToPost', {
      postId: projection.rebuild().posts[0].id, day: 'samedi', startTime: '09:00', endTime: '12:00',
    }, ADMIN)
    store.append({ ...slotEvent, id: '2', occurredAt: new Date().toISOString() })
    const volEvent = await handler.execute('CreateVolunteer', { name: 'Alice' }, ADMIN)
    store.append({ ...volEvent, id: '3', occurredAt: new Date().toISOString() })
    const state = projection.rebuild()
    expect(state.schedule).toBeNull()

    const event = await handler.execute('AssignVolunteer', { volunteerId: state.volunteers[0].id, slotId: state.posts[0].slots[0].id }, ADMIN)
    expect((event.payload as { editionId: string }).editionId).toBe(CURRENT_EDITION.id)
  })

  it('AssignVolunteer and UpdateSlotInPost refuse overlaps', async () => {
    let n = 0
    const apply = async (action: string, payload: unknown) => {
      const event = await handler.execute(action, payload, ADMIN)
      store.append({ ...event, id: String(++n), occurredAt: new Date().toISOString() })
    }
    await apply('CreatePost', { name: 'Bar', minVolunteers: 1 })
    const postId = projection.rebuild().posts[0].id
    await apply('AddSlotToPost', { postId, day: 'samedi', startTime: '10:00', endTime: '12:00' })
    await apply('AddSlotToPost', { postId, day: 'samedi', startTime: '19:00', endTime: '21:00' })
    await apply('CreateVolunteer', { name: 'Alice' })
    const { volunteers, posts } = projection.rebuild()
    const [s1, s2] = posts[0].slots
    await apply('AssignVolunteer', { volunteerId: volunteers[0].id, slotId: s1.id })
    await apply('AssignVolunteer', { volunteerId: volunteers[0].id, slotId: s2.id })
    // moving s1 onto 18:00-20:00 would overlap Alice's other slot s2
    await expect(handler.execute('UpdateSlotInPost', { postId, slotId: s1.id, day: 'samedi', startTime: '18:00', endTime: '20:00' }, ADMIN))
      .rejects.toThrow(volunteers[0].id)
    // a slot moved onto Alice's window blocks assigning her to it
    await apply('AddSlotToPost', { postId, day: 'samedi', startTime: '11:00', endTime: '13:00' })
    const s3 = projection.rebuild().posts[0].slots.find(s => s.window.startTime === '11:00')!
    await expect(handler.execute('AssignVolunteer', { volunteerId: volunteers[0].id, slotId: s3.id }, ADMIN))
      .rejects.toThrow('already has a slot overlapping')
  })

  it('CopySlotsToPost throws when source post not found', async () => {
    const targetPost = await handler.execute('CreatePost', { name: 'Bar', minVolunteers: 1 }, ADMIN)
    store.append({ ...targetPost, id: '1', occurredAt: new Date().toISOString() })
    
    await expect(handler.execute('CopySlotsToPost', { sourcePostId: 'x', targetPostId: '1' }, ADMIN))
      .rejects.toThrow('Source post not found')
  })

  it('CopySlotsToPost throws when target post not found', async () => {
    const sourcePost = await handler.execute('CreatePost', { name: 'Foo', minVolunteers: 1 }, ADMIN)
    store.append({ ...sourcePost, id: '1', occurredAt: new Date().toISOString() })
    
    const sourcePostId = (sourcePost.payload as { id: string }).id
    await expect(handler.execute('CopySlotsToPost', { sourcePostId, targetPostId: 'x' }, ADMIN))
      .rejects.toThrow('Target post not found')
  })

  it('CopySlotsToPost copies slots from source to target', async () => {
    const sourcePost = await handler.execute('CreatePost', { name: 'Foo', minVolunteers: 1 }, ADMIN)
    store.append({ ...sourcePost, id: '1', occurredAt: new Date().toISOString() })
    
    const state1 = projection.rebuild()
    const slotEvent = await handler.execute('AddSlotToPost', {
      postId: state1.posts[0].id,
      day: 'samedi', startTime: '09:00', endTime: '12:00',
    }, ADMIN)
    store.append({ ...slotEvent, id: '2', occurredAt: new Date().toISOString() })
    
    const targetPost = await handler.execute('CreatePost', { name: 'Bar', minVolunteers: 1 }, ADMIN)
    store.append({ ...targetPost, id: '3', occurredAt: new Date().toISOString() })
    
    const state = projection.rebuild()
    const copyEvent = await handler.execute('CopySlotsToPost', {
      sourcePostId: state.posts[0].id,
      targetPostId: state.posts[1].id
    }, ADMIN)
    
    expect(copyEvent.type).toBe('SlotsCopiedToPost')
    expect((copyEvent.payload as { copiedSlotCount: number }).copiedSlotCount).toBe(1)
  })

  it('throws on unknown action', () => {
    expect(() => handler.execute('UnknownAction', {}, ADMIN)).toThrow('Unknown action')
  })
  describe('volunteer presence', () => {
    const appendEvent = (event: { type: string; module: string; aggregateId: string | null; payload: unknown; occurredAt: string }, id: string) =>
      store.append({ ...event, id })

    it('SetVolunteerPresence returns VolunteerPresenceSet and projects it, lowercasing the day', async () => {
      appendEvent(await handler.execute('CreateVolunteer', { name: 'Alice' }, ADMIN), '1')
      const volunteerId = projection.rebuild().volunteers[0].id
      const event = await handler.execute('SetVolunteerPresence', { volunteerId, day: 'Samedi', presence: { kind: 'absent' } }, ADMIN)
      expect(event.type).toBe('VolunteerPresenceSet')
      appendEvent(event, '2')
      expect(projection.rebuild().presences).toEqual({ [volunteerId]: { samedi: { kind: 'absent' } } })
    })

    it('refuses an unknown volunteer and a reversed range with ValidationError', async () => {
      await expect(handler.execute('SetVolunteerPresence', { volunteerId: 'x', day: 'samedi', presence: { kind: 'allDay' } }, ADMIN))
        .rejects.toBeInstanceOf(ValidationError)
      appendEvent(await handler.execute('CreateVolunteer', { name: 'Alice' }, ADMIN), '1')
      const volunteerId = projection.rebuild().volunteers[0].id
      await expect(handler.execute('SetVolunteerPresence', { volunteerId, day: 'samedi', presence: { kind: 'range', from: '17:00', to: '14:00' } }, ADMIN))
        .rejects.toBeInstanceOf(ValidationError)
    })

    it('rejects a malformed payload with BadRequestError', async () => {
      await expect(handler.execute('SetVolunteerPresence', { volunteerId: 'v1', day: 'samedi', presence: { kind: 'maybe' } }, ADMIN))
        .rejects.toBeInstanceOf(BadRequestError)
    })
  })

  describe('edition days', () => {
    it('SetEditionDays returns EditionDaysSet built from the normalised dates, and projects it', async () => {
      const event = await handler.execute('SetEditionDays', { dates: ['2026-07-05', '2026-07-04'], extra: 'x' }, ADMIN)
      expect(event.type).toBe('EditionDaysSet')
      expect(event.payload).toEqual({ dates: ['2026-07-04', '2026-07-05'] })
      store.append({ ...event, id: '1' })
      expect(projection.rebuild().editionDays).toEqual(['2026-07-04', '2026-07-05'])
    })

    it('SetEditionDays refuses removing a day that only a Fest slot still uses', async () => {
      festSlotDays = ['samedi']
      await expect(handler.execute('SetEditionDays', { dates: [] }, ADMIN))
        .rejects.toThrow(new ValidationError("Ce jour a encore 1 créneau : supprime-les ou déplace-les d'abord."))
    })

    it('SetEditionDays counts Fest slots with Crew slots', async () => {
      const post = (await handler.execute('CreatePost', { name: 'Bar', minVolunteers: 1 }, ADMIN))
      store.append({ ...post, id: 'p1', occurredAt: new Date().toISOString() })
      const postId = projection.rebuild().posts[0].id
      const slot = await handler.execute('AddSlotToPost', { postId, day: 'samedi', startTime: '10:00', endTime: '12:00' }, ADMIN)
      store.append({ ...slot, id: 's1', occurredAt: new Date().toISOString() })
      festSlotDays = ['samedi', 'samedi']
      await expect(handler.execute('SetEditionDays', { dates: [] }, ADMIN))
        .rejects.toThrow(new ValidationError("Ce jour a encore 3 créneaux : supprime-les ou déplace-les d'abord."))
    })

    it('refuses invalid or same-named dates with ValidationError and a malformed payload with BadRequestError', async () => {
      await expect(handler.execute('SetEditionDays', { dates: ['2026-02-30'] }, ADMIN)).rejects.toBeInstanceOf(ValidationError)
      await expect(handler.execute('SetEditionDays', { dates: ['2026-07-04', '2026-07-11'] }, ADMIN)).rejects.toBeInstanceOf(ValidationError)
      await expect(handler.execute('SetEditionDays', { dates: 'x' }, ADMIN)).rejects.toBeInstanceOf(BadRequestError)
    })
  })

  describe('festival days only', () => {
    let n = 0
    const apply = async (action: string, payload: unknown) => {
      const event = await handler.execute(action, payload, ADMIN)
      store.append({ ...event, id: `fd-${++n}`, occurredAt: new Date().toISOString() })
    }
    const postWithSlot = async () => {
      await apply('CreatePost', { name: 'Bar', minVolunteers: 1 })
      const postId = projection.rebuild().posts[0].id
      await apply('AddSlotToPost', { postId, day: 'samedi', startTime: '10:00', endTime: '12:00' })
      return postId
    }

    it('AddSlotToPost refuses a day outside the festival', async () => {
      await apply('CreatePost', { name: 'Bar', minVolunteers: 1 })
      const postId = projection.rebuild().posts[0].id
      await expect(handler.execute('AddSlotToPost', { postId, day: 'dimanche', startTime: '10:00', endTime: '12:00' }, ADMIN))
        .rejects.toThrow(new ValidationError('Ce jour ne fait pas partie du festival.'))
    })

    it('AddSlotToPost asks for the festival days when none is configured', async () => {
      const bareStore = new EventStore(':memory:')
      const bareProjection = new CrewProjection(bareStore)
      const bareHandler = new CrewCommandHandler(bareProjection, { slotDays: () => [] })
      const created = await bareHandler.execute('CreatePost', { name: 'Bar', minVolunteers: 1 }, ADMIN)
      bareStore.append({ ...created, id: 'b1', occurredAt: new Date().toISOString() })
      await expect(bareHandler.execute('AddSlotToPost', { postId: bareProjection.rebuild().posts[0].id, day: 'samedi', startTime: '10:00', endTime: '12:00' }, ADMIN))
        .rejects.toThrow(new ValidationError("Indique d'abord les jours du festival."))
    })

    it('UpdateSlotInPost refuses moving a slot outside the festival', async () => {
      const postId = await postWithSlot()
      const slotId = projection.rebuild().posts[0].slots[0].id
      await expect(handler.execute('UpdateSlotInPost', { postId, slotId, day: 'lundi', startTime: '10:00', endTime: '12:00' }, ADMIN))
        .rejects.toThrow(new ValidationError('Ce jour ne fait pas partie du festival.'))
    })

    it('SetEditionDays can add a day while uncovered legacy slots exist', async () => {
      store.append({ id: 'l1', module: 'crew', type: 'PostCreated', aggregateId: 'p-old', payload: { id: 'p-old', name: 'Old', minVolunteers: 1, slots: [] }, occurredAt: '2024-01-01T10:00:00.000Z' })
      store.append({ id: 'l2', module: 'crew', type: 'SlotAddedToPost', aggregateId: 'p-old', payload: { id: 'p-old', name: 'Old', minVolunteers: 1, slots: [{ id: 's-old', postId: 'p-old', window: { day: 'lundi', startTime: '09:00', endTime: '10:00' } }] }, occurredAt: '2024-01-01T10:00:01.000Z' })
      expect((await handler.execute('SetEditionDays', { dates: ['2026-07-04', '2026-07-05'] }, ADMIN)).type).toBe('EditionDaysSet')
    })

    it('SetEditionDays refuses removing a day that still has slots, then accepts once the slot is gone', async () => {
      const postId = await postWithSlot()
      await expect(handler.execute('SetEditionDays', { dates: ['2026-07-05'] }, ADMIN))
        .rejects.toThrow(new ValidationError("Ce jour a encore 1 créneau : supprime-les ou déplace-les d'abord."))
      const slotId = projection.rebuild().posts[0].slots[0].id
      await apply('RemoveSlotFromPost', { postId, slotId })
      expect((await handler.execute('SetEditionDays', { dates: ['2026-07-05'] }, ADMIN)).type).toBe('EditionDaysSet')
    })

    it('CopySlotsToPost refuses legacy slots outside the festival, and replay stays lenient', async () => {
      store.append({ id: 'l1', module: 'crew', type: 'PostCreated', aggregateId: 'p-old', payload: { id: 'p-old', name: 'Old', minVolunteers: 1, slots: [] }, occurredAt: '2024-01-01T10:00:00.000Z' })
      store.append({ id: 'l2', module: 'crew', type: 'SlotAddedToPost', aggregateId: 'p-old', payload: { id: 'p-old', name: 'Old', minVolunteers: 1, slots: [{ id: 's-old', postId: 'p-old', window: { day: 'lundi', startTime: '09:00', endTime: '10:00' } }] }, occurredAt: '2024-01-01T10:00:01.000Z' })
      await apply('CreatePost', { name: 'New', minVolunteers: 1 })
      const target = projection.rebuild().posts.find(p => p.name === 'New')!.id
      expect(projection.rebuild().posts.find(p => p.id === 'p-old')!.slots).toHaveLength(1)
      await expect(handler.execute('CopySlotsToPost', { sourcePostId: 'p-old', targetPostId: target }, ADMIN))
        .rejects.toThrow(new ValidationError('Ce jour ne fait pas partie du festival.'))
    })
  })

  describe('post location and minimum', () => {
    const appendEvent = (event: { type: string; module: string; aggregateId: string | null; payload: unknown; occurredAt: string }, id: string) =>
      store.append({ ...event, id })

    it('UpdatePostLocation trims, projects, and survives a later slot change', async () => {
      appendEvent(await handler.execute('CreatePost', { name: 'Accueil', minVolunteers: 1 }, ADMIN), '1')
      const postId = projection.rebuild().posts[0].id
      const event = await handler.execute('UpdatePostLocation', { postId, location: '  Grande tente, côté scène ', extra: 'x' }, ADMIN)
      expect(event.type).toBe('PostLocationUpdated')
      expect(event.payload).toEqual({ postId, location: 'Grande tente, côté scène' })
      appendEvent(event, '2')
      appendEvent(await handler.execute('AddSlotToPost', { postId, day: 'samedi', startTime: '09:00', endTime: '12:00' }, ADMIN), '3')
      const post = projection.rebuild().posts[0]
      expect(post.location).toBe('Grande tente, côté scène')
      expect(post.slots).toHaveLength(1)
    })

    it('UpdatePostLocation refuses 121 characters and an unknown post', async () => {
      appendEvent(await handler.execute('CreatePost', { name: 'Accueil', minVolunteers: 1 }, ADMIN), '1')
      const postId = projection.rebuild().posts[0].id
      await expect(handler.execute('UpdatePostLocation', { postId, location: 'a'.repeat(121) }, ADMIN)).rejects.toBeInstanceOf(ValidationError)
      await expect(handler.execute('UpdatePostLocation', { postId: 'nope', location: 'x' }, ADMIN)).rejects.toThrow()
    })

    it('UpdatePostMinVolunteers projects 3 and refuses 0', async () => {
      appendEvent(await handler.execute('CreatePost', { name: 'Accueil', minVolunteers: 1 }, ADMIN), '1')
      const postId = projection.rebuild().posts[0].id
      await expect(handler.execute('UpdatePostMinVolunteers', { postId, minVolunteers: 0 }, ADMIN)).rejects.toBeInstanceOf(ValidationError)
      const event = await handler.execute('UpdatePostMinVolunteers', { postId, minVolunteers: 3 }, ADMIN)
      expect(event.payload).toEqual({ postId, minVolunteers: 3 })
      appendEvent(event, '2')
      expect(projection.rebuild().posts[0].minVolunteers).toBe(3)
    })

    it('rejects malformed payloads with BadRequestError', async () => {
      await expect(handler.execute('UpdatePostLocation', { postId: 'p', location: 3 }, ADMIN)).rejects.toBeInstanceOf(BadRequestError)
      await expect(handler.execute('UpdatePostMinVolunteers', { postId: 'p', minVolunteers: '3' }, ADMIN)).rejects.toBeInstanceOf(BadRequestError)
    })
  })

  describe('account links', () => {
    const appendEvent = (event: { type: string; module: string; aggregateId: string | null; payload: unknown; occurredAt: string }, id: string) =>
      store.append({ ...event, id })

    it('LinkAccount without volunteerId creates the volunteer and the link', async () => {
      const event = await handler.execute('LinkAccount', { accountId: 'kc-1', accountName: 'Léa Martin' }, ADMIN)
      expect(event.type).toBe('AccountLinked')
      appendEvent(event, '1')
      const state = projection.rebuild()
      expect(state.volunteers.map(v => v.name)).toEqual(['Léa Martin'])
      expect(state.accountLinks).toEqual([{ accountId: 'kc-1', volunteerId: state.volunteers[0].id }])
    })

    it('LinkAccount with volunteerId links an existing volunteer, UnlinkAccount removes it', async () => {
      appendEvent(await handler.execute('CreateVolunteer', { name: 'Alice' }, ADMIN), '1')
      const volunteerId = projection.rebuild().volunteers[0].id
      appendEvent(await handler.execute('LinkAccount', { accountId: 'kc-1', accountName: 'Alice', volunteerId }, ADMIN), '2')
      expect(projection.rebuild().accountLinks).toEqual([{ accountId: 'kc-1', volunteerId }])

      const unlinked = await handler.execute('UnlinkAccount', { accountId: 'kc-1' }, ADMIN)
      expect(unlinked.type).toBe('AccountUnlinked')
      appendEvent(unlinked, '3')
      expect(projection.rebuild().accountLinks).toEqual([])
    })

    it('LinkAccount refuses a volunteer linked to another account', async () => {
      appendEvent(await handler.execute('LinkAccount', { accountId: 'kc-1', accountName: 'Léa' }, ADMIN), '1')
      const volunteerId = projection.rebuild().volunteers[0].id
      await expect(handler.execute('LinkAccount', { accountId: 'kc-2', accountName: 'Léa', volunteerId }, ADMIN))
        .rejects.toBeInstanceOf(ValidationError)
    })

    it('UnlinkAccount refuses an account that is not linked', async () => {
      await expect(handler.execute('UnlinkAccount', { accountId: 'kc-1' }, ADMIN)).rejects.toBeInstanceOf(ValidationError)
    })

    it('rejects malformed account payloads with BadRequestError', async () => {
      await expect(handler.execute('LinkAccount', { accountId: '', accountName: 'Léa' }, ADMIN)).rejects.toBeInstanceOf(BadRequestError)
      await expect(handler.execute('LinkAccount', { accountId: 'kc-1', accountName: 42 }, ADMIN)).rejects.toBeInstanceOf(BadRequestError)
      await expect(handler.execute('LinkAccount', { accountId: 'kc-1', accountName: 'Léa', volunteerId: 7 }, ADMIN)).rejects.toBeInstanceOf(BadRequestError)
      await expect(handler.execute('UnlinkAccount', null, ADMIN)).rejects.toBeInstanceOf(BadRequestError)
    })
  })

  describe('staff own slots', () => {
    const STAFF: Actor = { id: 'u-tom', role: 'staff' }
    let n = 0
    const run = async (action: string, payload: unknown, actor: Actor = ADMIN) => {
      const event = await handler.execute(action, payload, actor)
      store.append({ ...event, id: `own-${++n}` })
      return event
    }
    let tomId: string, leaId: string, slotId: string

    beforeEach(async () => {
      n = 0
      await run('CreateVolunteer', { name: 'Tom' })
      await run('CreateVolunteer', { name: 'Léa' })
      const vs = projection.rebuild().volunteers
      tomId = vs[0].id
      leaId = vs[1].id
      await run('LinkAccount', { accountId: 'u-tom', accountName: 'Tom', volunteerId: tomId })
      await run('CreatePost', { name: 'Bar', minVolunteers: 2 })
      const postId = projection.rebuild().posts[0].id
      await run('AddSlotToPost', { postId, day: 'samedi', startTime: '19:00', endTime: '21:00' })
      slotId = projection.rebuild().posts[0].slots[0].id
    })

    const assigned = () => (projection.rebuild().schedule?.assignments ?? []).map((a: { volunteerId: string }) => a.volunteerId)

    it('TakeSlot assigns the volunteer linked to the account', async () => {
      await run('TakeSlot', { slotId }, STAFF)
      expect(assigned()).toEqual([tomId])
    })

    it('TakeSlot ignores a volunteerId in the payload', async () => {
      await run('TakeSlot', { slotId, volunteerId: leaId }, STAFF)
      expect(assigned()).toEqual([tomId])
    })

    it('an admin account with a link takes the slot for its own volunteer', async () => {
      await run('LinkAccount', { accountId: 'admin-1', accountName: 'Léa', volunteerId: leaId })
      await run('TakeSlot', { slotId, volunteerId: tomId }, ADMIN)
      expect(assigned()).toEqual([leaId])
    })

    it('an account without link is refused with forbidden and nothing is appended', async () => {
      const before = store.replayModule('crew').length
      await expect(handler.execute('TakeSlot', { slotId }, { id: 'u-nobody', role: 'staff' })).rejects.toThrow('forbidden')
      await expect(handler.execute('LeaveSlot', { slotId }, { id: 'u-nobody', role: 'staff' })).rejects.toThrow('forbidden')
      await expect(handler.execute('TakeSlot', { slotId }, ADMIN)).rejects.toThrow('forbidden')
      expect(store.replayModule('crew').length).toBe(before)
    })

    it('TakeSlot refuses an unknown slot', async () => {
      await expect(handler.execute('TakeSlot', { slotId: 'nope' }, STAFF)).rejects.toThrow('Slot not found')
    })

    it('TakeSlot is refused with slot-full once the minimum is reached', async () => {
      await run('AssignVolunteer', { volunteerId: leaId, slotId })
      await run('CreateVolunteer', { name: 'Inès' })
      const inesId = projection.rebuild().volunteers[2].id
      await run('AssignVolunteer', { volunteerId: inesId, slotId })
      await expect(handler.execute('TakeSlot', { slotId }, STAFF)).rejects.toThrow('slot-full')
    })

    it('LeaveSlot removes only the own assignment; leaving when not assigned is refused', async () => {
      await run('AssignVolunteer', { volunteerId: leaId, slotId })
      await expect(handler.execute('LeaveSlot', { slotId }, STAFF)).rejects.toThrow('not assigned')
      await run('TakeSlot', { slotId }, STAFF)
      await run('LeaveSlot', { slotId, volunteerId: leaId }, STAFF)
      expect(assigned()).toEqual([leaId])
    })

    it('LeaveSlot with no schedule yet is refused with not assigned', async () => {
      await expect(handler.execute('LeaveSlot', { slotId }, STAFF)).rejects.toThrow('not assigned')
    })

    it('rejects a missing slotId with BadRequestError', async () => {
      await expect(handler.execute('TakeSlot', {}, STAFF)).rejects.toBeInstanceOf(BadRequestError)
      await expect(handler.execute('LeaveSlot', { slotId: '' }, STAFF)).rejects.toBeInstanceOf(BadRequestError)
    })

    describe('MoveToSlot', () => {
      let accueilSlot: string, cuisineSlot: string
      beforeEach(async () => {
        // slotId = Bar samedi 19:00-21:00 (min 2). Add Accueil samedi 20:00-22:00 (min 2) and Cuisine samedi 21:30-23:00.
        await run('CreatePost', { name: 'Accueil', minVolunteers: 2 })
        const accueilId = projection.rebuild().posts[1].id
        await run('AddSlotToPost', { postId: accueilId, day: 'samedi', startTime: '20:00', endTime: '22:00' })
        accueilSlot = projection.rebuild().posts[1].slots[0].id
        await run('CreatePost', { name: 'Cuisine', minVolunteers: 1 })
        const cuisineId = projection.rebuild().posts[2].id
        await run('AddSlotToPost', { postId: cuisineId, day: 'samedi', startTime: '21:30', endTime: '23:00' })
        cuisineSlot = projection.rebuild().posts[2].slots[0].id
      })
      const slotsOfTom = () => (projection.rebuild().schedule?.assignments ?? []).filter((a: { volunteerId: string }) => a.volunteerId === tomId).map((a: { slotId: string }) => a.slotId)

      it('moves the volunteer linked to the account, ignoring the overlap with the slot left', async () => {
        await run('TakeSlot', { slotId }, STAFF)
        const event = await run('MoveToSlot', { fromSlotId: slotId, toSlotId: accueilSlot, volunteerId: leaId }, STAFF)
        expect(event.type).toBe('VolunteerMoved')
        expect(slotsOfTom()).toEqual([accueilSlot])
      })

      it('a full target is refused with slot-full and the volunteer stays on the origin slot after replay', async () => {
        await run('TakeSlot', { slotId }, STAFF)
        await run('AssignVolunteer', { volunteerId: leaId, slotId: accueilSlot })
        await run('CreateVolunteer', { name: 'Inès' })
        const inesId = projection.rebuild().volunteers[2].id
        await run('AssignVolunteer', { volunteerId: inesId, slotId: accueilSlot })
        const before = store.replayModule('crew').length
        await expect(handler.execute('MoveToSlot', { fromSlotId: slotId, toSlotId: accueilSlot }, STAFF)).rejects.toThrow('slot-full')
        expect(store.replayModule('crew').length).toBe(before)
        expect(slotsOfTom()).toEqual([slotId])
      })

      it('a target overlapping a third slot of the volunteer is refused with a conflict', async () => {
        await run('TakeSlot', { slotId }, STAFF)
        await run('TakeSlot', { slotId: cuisineSlot }, STAFF)
        // Accueil 20-22 overlaps Cuisine 21:30-23
        await expect(handler.execute('MoveToSlot', { fromSlotId: slotId, toSlotId: accueilSlot }, STAFF)).rejects.toBeInstanceOf(ConflictError)
        expect(slotsOfTom().sort()).toEqual([slotId, cuisineSlot].sort())
      })

      it('refuses when not on the origin slot, an unknown target, an account without link and a bad payload', async () => {
        await expect(handler.execute('MoveToSlot', { fromSlotId: slotId, toSlotId: accueilSlot }, STAFF)).rejects.toThrow('not assigned')
        await run('TakeSlot', { slotId }, STAFF)
        await expect(handler.execute('MoveToSlot', { fromSlotId: slotId, toSlotId: 'nope' }, STAFF)).rejects.toThrow('Slot not found')
        await expect(handler.execute('MoveToSlot', { fromSlotId: slotId, toSlotId: accueilSlot }, { id: 'u-nobody', role: 'staff' })).rejects.toThrow('forbidden')
        await expect(handler.execute('MoveToSlot', { fromSlotId: slotId }, STAFF)).rejects.toBeInstanceOf(BadRequestError)
      })

      it('a log containing VolunteerMoved replays; an old log without it replays too', async () => {
        await run('TakeSlot', { slotId }, STAFF)
        const oldState = projection.rebuild()
        expect(oldState.schedule?.assignments).toHaveLength(1)
        await run('MoveToSlot', { fromSlotId: slotId, toSlotId: accueilSlot }, STAFF)
        expect(projection.rebuild().schedule?.assignments.map((a: { slotId: string }) => a.slotId)).toEqual([accueilSlot])
      })
    })

    it('SetVolunteerPresence: staff for self accepted, for another forbidden, admin for anyone accepted', async () => {
      const presence = { kind: 'allDay' }
      expect((await handler.execute('SetVolunteerPresence', { volunteerId: tomId, day: 'samedi', presence }, STAFF)).type).toBe('VolunteerPresenceSet')
      await expect(handler.execute('SetVolunteerPresence', { volunteerId: leaId, day: 'samedi', presence }, STAFF)).rejects.toThrow('forbidden')
      await expect(handler.execute('SetVolunteerPresence', { volunteerId: tomId, day: 'samedi', presence }, { id: 'u-nobody', role: 'staff' })).rejects.toThrow('forbidden')
      expect((await handler.execute('SetVolunteerPresence', { volunteerId: leaId, day: 'samedi', presence }, ADMIN)).type).toBe('VolunteerPresenceSet')
    })
  })
})
