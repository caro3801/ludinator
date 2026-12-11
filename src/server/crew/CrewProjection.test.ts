import { describe, it, expect } from 'vitest'
import { CrewProjection } from './CrewProjection'
import { EventStore } from '../EventStore'
import { ResetModule } from '../application/usecases/ResetModule'
import { Volunteer } from '../../crew/domain/model/Volunteer'
import { Post } from '../../crew/domain/model/Post'
import { Schedule } from '../../crew/domain/model/Schedule'
import { conflictsOf } from '../../crew/domain/model/overlap'
import { TimeWindow } from '../../crew/domain/model/TimeWindow'

describe('CrewProjection', () => {
  it('starts with empty state', () => {
    const store = new EventStore(':memory:')
    const state = new CrewProjection(store).rebuild()
    expect(state.volunteers).toEqual([])
    expect(state.posts).toEqual([])
    expect(state.schedule).toBeNull()
  })

  it('adds volunteer from VolunteerCreated', () => {
    const store = new EventStore(':memory:')
    const volunteer = Volunteer.create('Alice').toJSON()
    store.append({ id: '1', module: 'crew', type: 'VolunteerCreated', aggregateId: volunteer.id, payload: volunteer, occurredAt: new Date().toISOString() })
    const state = new CrewProjection(store).rebuild()
    expect(state.volunteers).toHaveLength(1)
    expect(state.volunteers[0].name).toBe('Alice')
  })

  it('removes volunteer from VolunteerDeleted and cascades assignments', () => {
    const store = new EventStore(':memory:')
    const volunteer = Volunteer.create('Alice')
    const p = Post.create('Accueil', 2)
    p.addSlot(new TimeWindow('samedi', '09:00', '12:00'))
    const slot = p.slots[0]
    const schedule = Schedule.create('edition-2024')
    schedule.assign(volunteer, slot, new Map())

    store.append({ id: '1', module: 'crew', type: 'VolunteerCreated', aggregateId: volunteer.id, payload: volunteer.toJSON(), occurredAt: '2024-01-01T10:00:00.000Z' })
    store.append({ id: '2', module: 'crew', type: 'VolunteerAssigned', aggregateId: schedule.id, payload: schedule.toJSON(), occurredAt: '2024-01-01T10:00:01.000Z' })
    store.append({ id: '3', module: 'crew', type: 'VolunteerDeleted', aggregateId: volunteer.id, payload: { volunteerId: volunteer.id }, occurredAt: '2024-01-01T10:00:02.000Z' })

    const state = new CrewProjection(store).rebuild()
    expect(state.volunteers).toHaveLength(0)
    expect(state.schedule!.assignments).toHaveLength(0)
  })

  it('adds post from PostCreated', () => {
    const store = new EventStore(':memory:')
    const post = Post.create('Bar', 1).toJSON()
    store.append({ id: '1', module: 'crew', type: 'PostCreated', aggregateId: post.id, payload: post, occurredAt: new Date().toISOString() })
    const state = new CrewProjection(store).rebuild()
    expect(state.posts).toHaveLength(1)
    expect(state.posts[0].name).toBe('Bar')
  })

  it('an old PostCreated without location replays as an empty location', () => {
    const store = new EventStore(':memory:')
    const old = { id: 'p1', name: 'Bar', minVolunteers: 1, slots: [] }
    store.append({ id: '1', module: 'crew', type: 'PostCreated', aggregateId: 'p1', payload: old, occurredAt: new Date().toISOString() })
    expect(new CrewProjection(store).rebuild().posts[0].location).toBe('')
  })

  it('PostLocationUpdated and PostMinVolunteersUpdated modify the post', () => {
    const store = new EventStore(':memory:')
    const post = Post.create('Bar', 1).toJSON()
    store.append({ id: '1', module: 'crew', type: 'PostCreated', aggregateId: post.id, payload: post, occurredAt: '2024-01-01T10:00:00.000Z' })
    store.append({ id: '2', module: 'crew', type: 'PostLocationUpdated', aggregateId: post.id, payload: { postId: post.id, location: 'Scène' }, occurredAt: '2024-01-01T10:00:01.000Z' })
    store.append({ id: '3', module: 'crew', type: 'PostMinVolunteersUpdated', aggregateId: post.id, payload: { postId: post.id, minVolunteers: 4 }, occurredAt: '2024-01-01T10:00:02.000Z' })
    const [p] = new CrewProjection(store).rebuild().posts
    expect(p.location).toBe('Scène')
    expect(p.minVolunteers).toBe(4)
    expect(p.name).toBe('Bar')
  })

  it('keeps the location after a slot is added or updated (full-post events)', () => {
    const store = new EventStore(':memory:')
    const post = Post.create('Bar', 1)
    store.append({ id: '1', module: 'crew', type: 'PostCreated', aggregateId: post.id, payload: post.toJSON(), occurredAt: '2024-01-01T10:00:00.000Z' })
    post.updateLocation('Scène')
    store.append({ id: '2', module: 'crew', type: 'PostLocationUpdated', aggregateId: post.id, payload: { postId: post.id, location: 'Scène' }, occurredAt: '2024-01-01T10:00:01.000Z' })
    const slot = post.addSlot(new TimeWindow('samedi', '09:00', '12:00'))
    store.append({ id: '3', module: 'crew', type: 'SlotAddedToPost', aggregateId: post.id, payload: post.toJSON(), occurredAt: '2024-01-01T10:00:02.000Z' })
    post.updateSlotWindow(slot.id, new TimeWindow('samedi', '10:00', '12:00'))
    store.append({ id: '4', module: 'crew', type: 'SlotUpdatedInPost', aggregateId: post.id, payload: post.toJSON(), occurredAt: '2024-01-01T10:00:03.000Z' })
    const [p] = new CrewProjection(store).rebuild().posts
    expect(p.location).toBe('Scène')
    expect(p.slots[0].window.startTime).toBe('10:00')
  })

  describe('legacy logs without location', () => {
    const slot = { id: 's1', postId: 'p1', window: { day: 'samedi', startTime: '09:00', endTime: '12:00' } }
    const legacy = (slots: unknown[] = [], name = 'Bar', id = 'p1') => ({ id, name, minVolunteers: 1, slots })
    const replay = (events: { type: string; payload: unknown }[]) => {
      const store = new EventStore(':memory:')
      events.forEach((e, i) => store.append({ id: String(i), module: 'crew', type: e.type, aggregateId: 'p1', payload: e.payload, occurredAt: `2024-01-01T10:00:0${i}.000Z` }))
      return new CrewProjection(store).rebuild().posts
    }

    it('PostCreated, SlotAddedToPost, PostNameUpdated all replay as an empty location', () => {
      const posts = replay([
        { type: 'PostCreated', payload: legacy() },
        { type: 'SlotAddedToPost', payload: legacy([slot]) },
        { type: 'PostNameUpdated', payload: legacy([slot], 'Buvette') },
      ])
      expect(posts[0].name).toBe('Buvette')
      expect(posts[0].location).toBe('')
    })

    it('SlotUpdatedInPost replays as an empty location', () => {
      const posts = replay([
        { type: 'PostCreated', payload: legacy([slot]) },
        { type: 'SlotUpdatedInPost', payload: legacy([slot]) },
      ])
      expect(posts[0].location).toBe('')
    })

    it('SlotRemovedFromPost replays as an empty location', () => {
      const posts = replay([
        { type: 'PostCreated', payload: legacy([slot]) },
        { type: 'SlotRemovedFromPost', payload: { post: legacy([]), slotId: 's1' } },
      ])
      expect(posts[0].location).toBe('')
    })

    it('SlotsCopiedToPost replays both posts with an empty location', () => {
      const posts = replay([
        { type: 'PostCreated', payload: legacy([slot]) },
        { type: 'PostCreated', payload: legacy([], 'Cible', 'p2') },
        { type: 'SlotsCopiedToPost', payload: { sourcePost: legacy([slot]), targetPost: legacy([slot], 'Cible', 'p2'), copiedSlotCount: 1 } },
      ])
      expect(posts.map(p => p.location)).toEqual(['', ''])
    })
  })

  it('removes post from PostDeleted and cascades slot assignments', () => {
    const store = new EventStore(':memory:')
    const volunteer = Volunteer.create('Alice')
    const p = Post.create('Accueil', 2)
    p.addSlot(new TimeWindow('samedi', '09:00', '12:00'))
    const slot = p.slots[0]
    const schedule = Schedule.create('edition-2024')
    schedule.assign(volunteer, slot, new Map())

    store.append({ id: '1', module: 'crew', type: 'PostCreated', aggregateId: p.id, payload: p.toJSON(), occurredAt: '2024-01-01T10:00:00.000Z' })
    store.append({ id: '2', module: 'crew', type: 'VolunteerAssigned', aggregateId: schedule.id, payload: schedule.toJSON(), occurredAt: '2024-01-01T10:00:01.000Z' })
    store.append({ id: '3', module: 'crew', type: 'PostDeleted', aggregateId: p.id, payload: { postId: p.id }, occurredAt: '2024-01-01T10:00:02.000Z' })

    const state = new CrewProjection(store).rebuild()
    expect(state.posts).toHaveLength(0)
    expect(state.schedule!.assignments).toHaveLength(0)
  })

  it('tracks assignment in schedule from VolunteerAssigned', () => {
    const store = new EventStore(':memory:')
    const volunteer = Volunteer.create('Alice')
    const p = Post.create('Accueil', 2)
    p.addSlot(new TimeWindow('samedi', '09:00', '12:00'))
    const slot = p.slots[0]
    const schedule = Schedule.create('edition-2024')
    schedule.assign(volunteer, slot, new Map())

    store.append({ id: '1', module: 'crew', type: 'VolunteerAssigned', aggregateId: schedule.id, payload: schedule.toJSON(), occurredAt: new Date().toISOString() })
    const state = new CrewProjection(store).rebuild()
    expect(state.schedule).not.toBeNull()
    expect(state.schedule!.assignments).toHaveLength(1)
  })

  it('VolunteerMoved replaces the schedule with the snapshot carried by the event', () => {
    const store = new EventStore(':memory:')
    const schedule = { id: 's', editionId: 'e', assignments: [{ id: 'a1', volunteerId: 'tom', slotId: 'slot-2' }] }
    store.append({ id: 'm1', module: 'crew', type: 'VolunteerMoved', aggregateId: 's', payload: { volunteerId: 'tom', fromSlotId: 'slot-1', toSlotId: 'slot-2', schedule }, occurredAt: new Date().toISOString() })
    expect(new CrewProjection(store).rebuild().schedule).toEqual(schedule)
  })

  it('copies slots to target post from SlotsCopiedToPost', () => {
    const store = new EventStore(':memory:')
    const sourcePost = Post.create('Source', 1)
    sourcePost.addSlot(new TimeWindow('samedi', '09:00', '12:00'))
    sourcePost.addSlot(new TimeWindow('samedi', '14:00', '18:00'))
    const targetPost = Post.create('Target', 1)

    store.append({ id: '1', module: 'crew', type: 'PostCreated', aggregateId: sourcePost.id, payload: sourcePost.toJSON(), occurredAt: '2024-01-01T10:00:00.000Z' })
    store.append({ id: '2', module: 'crew', type: 'PostCreated', aggregateId: targetPost.id, payload: targetPost.toJSON(), occurredAt: '2024-01-01T10:00:01.000Z' })
    
    targetPost.addSlot(new TimeWindow('samedi', '09:00', '12:00'))
    
    store.append({ 
      id: '3', 
      module: 'crew', 
      type: 'SlotsCopiedToPost', 
      aggregateId: targetPost.id, 
      payload: { 
        sourcePost: sourcePost.toJSON(), 
        targetPost: targetPost.toJSON(),
        copiedSlotCount: 1 
      }, 
      occurredAt: '2024-01-01T10:00:02.000Z' 
    })

    const state = new CrewProjection(store).rebuild()
    expect(state.posts).toHaveLength(2)
    const updatedTargetPost = state.posts.find(p => p.id === targetPost.id)
    expect(updatedTargetPost?.slots).toHaveLength(1)
    expect(updatedTargetPost?.slots[0].window.day).toBe('samedi')
  })
  describe('account links', () => {
    const at = (n: number) => `2024-01-01T10:00:0${n}.000Z`
    const created = (id: string, v: { id: string; name: string }, n: number) =>
      ({ id, module: 'crew', type: 'VolunteerCreated', aggregateId: v.id, payload: v, occurredAt: at(n) })
    const linked = (id: string, payload: object, n: number) =>
      ({ id, module: 'crew', type: 'AccountLinked', aggregateId: 'kc-1', payload, occurredAt: at(n) })

    it('a log without any link event projects accountLinks: []', () => {
      const store = new EventStore(':memory:')
      store.append(created('1', { id: 'v1', name: 'Léa' }, 0))
      expect(new CrewProjection(store).rebuild().accountLinks).toEqual([])
    })

    it('VolunteerCreated then AccountLinked projects the link', () => {
      const store = new EventStore(':memory:')
      store.append(created('1', { id: 'v1', name: 'Léa' }, 0))
      store.append(linked('2', { accountId: 'kc-1', volunteerId: 'v1' }, 1))
      expect(new CrewProjection(store).rebuild().accountLinks).toEqual([{ accountId: 'kc-1', volunteerId: 'v1' }])
    })

    it('AccountLinked with newVolunteer adds the volunteer', () => {
      const store = new EventStore(':memory:')
      store.append(linked('1', { accountId: 'kc-1', volunteerId: 'v9', newVolunteer: { id: 'v9', name: 'Léa Martin' } }, 0))
      const state = new CrewProjection(store).rebuild()
      expect(state.volunteers).toEqual([{ id: 'v9', name: 'Léa Martin' }])
      expect(state.accountLinks).toEqual([{ accountId: 'kc-1', volunteerId: 'v9' }])
    })

    it('a second AccountLinked for the same account moves the link', () => {
      const store = new EventStore(':memory:')
      store.append(created('1', { id: 'v1', name: 'Léa' }, 0))
      store.append(created('2', { id: 'v2', name: 'Paul' }, 1))
      store.append(linked('3', { accountId: 'kc-1', volunteerId: 'v1' }, 2))
      store.append(linked('4', { accountId: 'kc-1', volunteerId: 'v2' }, 3))
      expect(new CrewProjection(store).rebuild().accountLinks).toEqual([{ accountId: 'kc-1', volunteerId: 'v2' }])
    })

    it('VolunteerDeleted removes the link of that volunteer', () => {
      const store = new EventStore(':memory:')
      store.append(created('1', { id: 'v1', name: 'Léa' }, 0))
      store.append(linked('2', { accountId: 'kc-1', volunteerId: 'v1' }, 1))
      store.append({ id: '3', module: 'crew', type: 'VolunteerDeleted', aggregateId: 'v1', payload: { volunteerId: 'v1' }, occurredAt: at(2) })
      expect(new CrewProjection(store).rebuild().accountLinks).toEqual([])
    })

    it('AccountUnlinked removes the link', () => {
      const store = new EventStore(':memory:')
      store.append(created('1', { id: 'v1', name: 'Léa' }, 0))
      store.append(linked('2', { accountId: 'kc-1', volunteerId: 'v1' }, 1))
      store.append({ id: '3', module: 'crew', type: 'AccountUnlinked', aggregateId: 'kc-1', payload: { accountId: 'kc-1' }, occurredAt: at(2) })
      expect(new CrewProjection(store).rebuild().accountLinks).toEqual([])
    })

    it('a crew reset clears the links', async () => {
      const store = new EventStore(':memory:')
      store.append(created('1', { id: 'v1', name: 'Léa' }, 0))
      store.append(linked('2', { accountId: 'kc-1', volunteerId: 'v1' }, 1))
      await new ResetModule(store).execute('crew')
      expect(new CrewProjection(store).rebuild().accountLinks).toEqual([])
    })
  })

  describe('volunteer presences', () => {
    const at = (n: number) => `2024-01-01T10:00:0${n}.000Z`
    const created = (id: string, v: { id: string; name: string }, n: number) =>
      ({ id, module: 'crew', type: 'VolunteerCreated', aggregateId: v.id, payload: v, occurredAt: at(n) })
    const presenceSet = (id: string, volunteerId: string, day: string, presence: object, n: number) =>
      ({ id, module: 'crew', type: 'VolunteerPresenceSet', aggregateId: volunteerId, payload: { volunteerId, day, presence }, occurredAt: at(n) })

    it('an old log projects presences: {}', () => {
      const store = new EventStore(':memory:')
      store.append(created('1', { id: 'v1', name: 'Léa' }, 0))
      expect(new CrewProjection(store).rebuild().presences).toEqual({})
    })

    it('the last VolunteerPresenceSet for a volunteer and day wins', () => {
      const store = new EventStore(':memory:')
      store.append(created('1', { id: 'v1', name: 'Léa' }, 0))
      store.append(presenceSet('2', 'v1', 'samedi', { kind: 'absent' }, 1))
      expect(new CrewProjection(store).rebuild().presences).toEqual({ v1: { samedi: { kind: 'absent' } } })
      store.append(presenceSet('3', 'v1', 'samedi', { kind: 'allDay' }, 2))
      store.append(presenceSet('4', 'v1', 'dimanche', { kind: 'range', from: '14:00', to: '17:00' }, 3))
      expect(new CrewProjection(store).rebuild().presences).toEqual({
        v1: { samedi: { kind: 'allDay' }, dimanche: { kind: 'range', from: '14:00', to: '17:00' } },
      })
    })

    it('VolunteerDeleted removes the presences of that volunteer only', () => {
      const store = new EventStore(':memory:')
      store.append(created('1', { id: 'v1', name: 'Léa' }, 0))
      store.append(created('2', { id: 'v2', name: 'Paul' }, 1))
      store.append(presenceSet('3', 'v1', 'samedi', { kind: 'absent' }, 2))
      store.append(presenceSet('4', 'v2', 'samedi', { kind: 'absent' }, 3))
      store.append({ id: '5', module: 'crew', type: 'VolunteerDeleted', aggregateId: 'v1', payload: { volunteerId: 'v1' }, occurredAt: at(4) })
      expect(new CrewProjection(store).rebuild().presences).toEqual({ v2: { samedi: { kind: 'absent' } } })
    })

    it('a crew reset clears the presences', async () => {
      const store = new EventStore(':memory:')
      store.append(created('1', { id: 'v1', name: 'Léa' }, 0))
      store.append(presenceSet('2', 'v1', 'samedi', { kind: 'absent' }, 1))
      await new ResetModule(store).execute('crew')
      expect(new CrewProjection(store).rebuild().presences).toEqual({})
    })
  })

  it('replays an old log that already contains overlapping assignments without error', () => {
    const store = new EventStore(':memory:')
    const window = { day: 'samedi', startTime: '18:00', endTime: '20:00' }
    const overlapping = { day: 'samedi', startTime: '19:00', endTime: '21:00' }
    const post = { id: 'p1', name: 'Bar', minVolunteers: 1, slots: [
      { id: 's1', postId: 'p1', window }, { id: 's2', postId: 'p1', window: overlapping },
    ] }
    const a1 = { id: 'a1', volunteerId: 'v1', slotId: 's1', window }
    const a2 = { id: 'a2', volunteerId: 'v1', slotId: 's2', window: overlapping }
    store.append({ id: '1', module: 'crew', type: 'PostCreated', aggregateId: 'p1', payload: post, occurredAt: '2024-01-01T10:00:00.000Z' })
    store.append({ id: '2', module: 'crew', type: 'VolunteerAssigned', aggregateId: 'sch', payload: { id: 'sch', editionId: 'e', assignments: [a1] }, occurredAt: '2024-01-01T10:00:01.000Z' })
    store.append({ id: '3', module: 'crew', type: 'VolunteerAssigned', aggregateId: 'sch', payload: { id: 'sch', editionId: 'e', assignments: [a1, a2] }, occurredAt: '2024-01-01T10:00:02.000Z' })

    const state = new CrewProjection(store).rebuild()
    expect(state.schedule!.assignments).toHaveLength(2)
    expect(conflictsOf(state)).toEqual([{ volunteerId: 'v1', slotIdA: 's1', slotIdB: 's2' }])
  })

  describe('edition days', () => {
    const at = (n: number) => `2024-01-01T10:00:0${n}.000Z`
    const daysSet = (id: string, dates: string[], n: number) =>
      ({ id, module: 'crew', type: 'EditionDaysSet', aggregateId: null, payload: { dates }, occurredAt: at(n) })

    it('an old log projects editionDays: []', () => {
      expect(new CrewProjection(new EventStore(':memory:')).rebuild().editionDays).toEqual([])
    })

    it('the last EditionDaysSet wins', () => {
      const store = new EventStore(':memory:')
      store.append(daysSet('1', ['2026-07-04'], 0))
      store.append(daysSet('2', ['2026-07-04', '2026-07-05'], 1))
      expect(new CrewProjection(store).rebuild().editionDays).toEqual(['2026-07-04', '2026-07-05'])
    })

    it('a crew reset clears them', async () => {
      const store = new EventStore(':memory:')
      store.append(daysSet('1', ['2026-07-04'], 0))
      await new ResetModule(store).execute('crew')
      expect(new CrewProjection(store).rebuild().editionDays).toEqual([])
    })
  })
})
