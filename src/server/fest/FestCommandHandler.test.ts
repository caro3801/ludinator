import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { FestCommandHandler } from './FestCommandHandler'
import { FestProjection } from './FestProjection'
import { EventStore } from '../EventStore'
import { CURRENT_EDITION } from '../../shared/edition'
import { BadRequestError } from '../BadRequestError'
import type { Actor } from '../auth/domain/Actor'
import { CommandDispatcher } from '../CommandDispatcher'
import { Database } from 'bun:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rmSync } from 'node:fs'

const ADMIN: Actor = { id: 'admin-1', role: 'admin' }

describe('FestCommandHandler', () => {
  let store: EventStore
  let projection: FestProjection
  let handler: FestCommandHandler
  let editionDays: string[]

  beforeEach(() => {
    store = new EventStore(':memory:')
    projection = new FestProjection(store)
    editionDays = ['2026-07-04'] // a samedi
    handler = new FestCommandHandler(projection, { editionDays: () => editionDays, lastFestResetAt: () => null })
  })

  it('CreateActivity returns ActivityCreated', () => {
    const event = handler.execute('CreateActivity', { name: 'Escape Game' }, ADMIN)
    expect(event.type).toBe('ActivityCreated')
    expect((event.payload as { name: string }).name).toBe('Escape Game')
  })

  it('UpdateActivityName throws when activity not found', () => {
    expect(() => handler.execute('UpdateActivityName', { activityId: 'x', name: 'New Name' }, ADMIN))
      .toThrow('Activity not found')
  })

  it('DeleteActivity returns ActivityDeleted', () => {
    const created = handler.execute('CreateActivity', { name: 'Quiz' }, ADMIN)
    store.append({ ...created, id: 'c1', occurredAt: new Date().toISOString() })
    const activityId = projection.rebuild().activities[0].id
    const event = handler.execute('DeleteActivity', { activityId, registrationIds: [] }, ADMIN)
    expect(event.type).toBe('ActivityDeleted')
  })

  it('DeleteActivity throws when activity not found', () => {
    expect(() => handler.execute('DeleteActivity', { activityId: 'x', registrationIds: [] }, ADMIN)).toThrow('Activity not found')
  })

  it('AddSlotToActivity throws when activity not found', () => {
    expect(() => handler.execute('AddSlotToActivity', { activityId: 'x', day: 'samedi', startTime: '10:00', endTime: '12:00' }, ADMIN))
      .toThrow('Activity not found')
  })

  describe('festival days only', () => {
    const withActivity = (): string => {
      const created = handler.execute('CreateActivity', { name: 'Quiz' }, ADMIN)
      store.append({ ...created, id: 'c1', occurredAt: new Date().toISOString() })
      return projection.rebuild().activities[0].id
    }

    it('normalises the day of a new slot', () => {
      const activityId = withActivity()
      const event = handler.execute('AddSlotToActivity', { activityId, day: 'Samedi ', startTime: '10:00', endTime: '12:00' }, ADMIN)
      expect((event.payload as { slots: { window: { day: string } }[] }).slots[0].window.day).toBe('samedi')
    })

    it('asks for the festival days when none is configured', () => {
      const activityId = withActivity()
      editionDays = []
      expect(() => handler.execute('AddSlotToActivity', { activityId, day: 'samedi', startTime: '10:00', endTime: '12:00' }, ADMIN))
        .toThrow("Indique d'abord les jours du festival.")
    })

    it('refuses a day outside the festival', () => {
      const activityId = withActivity()
      expect(() => handler.execute('AddSlotToActivity', { activityId, day: 'lundi', startTime: '10:00', endTime: '12:00' }, ADMIN))
        .toThrow('Ce jour ne fait pas partie du festival.')
    })

    it('refuses a malformed time', () => {
      const activityId = withActivity()
      expect(() => handler.execute('AddSlotToActivity', { activityId, day: 'samedi', startTime: '9h', endTime: '12:00' }, ADMIN)).toThrow()
    })

    it('replays an old log holding a slot on saturday', () => {
      store.append({ id: 'old1', module: 'fest', type: 'ActivityCreated', aggregateId: 'a-old', payload: { id: 'a-old', name: 'Quiz', location: null, slots: [] }, occurredAt: '2024-01-01T00:00:00.000Z' })
      store.append({ id: 'old2', module: 'fest', type: 'SlotAddedToActivity', aggregateId: 'a-old', payload: { id: 'a-old', name: 'Quiz', location: null, slots: [{ id: 's-old', activityId: 'a-old', window: { day: 'saturday', startTime: '9h', endTime: '10h' }, minParticipants: null, maxParticipants: null, registrations: [] }] }, occurredAt: '2024-01-01T00:00:01.000Z' })
      const event = handler.execute('UpdateActivityName', { activityId: 'a-old', name: 'Quiz 2' }, ADMIN)
      expect(event.type).toBe('ActivityNameUpdated')
      expect(projection.rebuild().activities[0].slots[0].window.day).toBe('saturday')
    })
  })

  it('AddSubCounter on an empty state creates the entry log for the current edition', () => {
    expect(projection.rebuild().entryLog).toBeNull()
    const event = handler.execute('AddSubCounter', { label: 'Samedi' }, ADMIN)
    expect((event.payload as { editionId: string }).editionId).toBe(CURRENT_EDITION.id)
  })

  it('AddSubCounter creates a new log when none exists', () => {
    const event = handler.execute('AddSubCounter', { label: 'Samedi' }, ADMIN)
    expect(event.type).toBe('SubCounterAdded')
    expect((event.payload as { subCounters: { label: string }[] }).subCounters[0].label).toBe('Samedi')
  })

  it('RecordSubCounterEntries throws when no entry log', () => {
    expect(() => handler.execute('RecordSubCounterEntries', { subCounterId: 'x', adults: 1, children: 0, families: 0 }, ADMIN))
      .toThrow('No entry log found')
  })

  it('full activity flow: create, add slot, register', () => {
    const actEvent = handler.execute('CreateActivity', { name: 'Quiz' }, ADMIN)
    store.append({ ...actEvent, id: '1', occurredAt: new Date().toISOString() })

    const state1 = projection.rebuild()
    const slotEvent = handler.execute('AddSlotToActivity', {
      activityId: state1.activities[0].id,
      day: 'samedi', startTime: '10:00', endTime: '12:00',
    }, ADMIN)
    store.append({ ...slotEvent, id: '2', occurredAt: new Date().toISOString() })

    const state = projection.rebuild()
    const activityId = state.activities[0].id
    const slotId = state.activities[0].slots[0].id

    const regEvent = handler.execute('RegisterToActivity', { activityId, slotId, registrationId: 'r-1', personName: ' Alice ' }, ADMIN)
    expect(regEvent.type).toBe('RegistrationAdded')
    expect((regEvent.payload as { slots: { registrations: { id: string }[] }[] }).slots[0].registrations[0].id).toBe('r-1')
    expect(regEvent.effects).toEqual({ setNames: [{ registrationId: 'r-1', name: 'Alice' }] })
  })

  it('full entry log flow: add sub-counter, record entries', () => {
    const addEvent = handler.execute('AddSubCounter', { label: 'Samedi' }, ADMIN)
    store.append({ ...addEvent, id: '1', occurredAt: new Date().toISOString() })

    const state1 = projection.rebuild()
    const subCounterId = state1.entryLog!.subCounters[0].id
    const recordEvent = handler.execute('RecordSubCounterEntries', { subCounterId, adults: 5, children: 2, families: 0 }, ADMIN)
    expect(recordEvent.type).toBe('EntriesRecorded')
    expect((recordEvent.payload as { subCounters: { batches: { adults: number }[] }[] }).subCounters[0].batches[0].adults).toBe(5)
  })

  it('throws on unknown action', () => {
    expect(() => handler.execute('UnknownAction', {}, ADMIN)).toThrow('Unknown action')
  })

  it('a malformed staff payload throws BadRequestError before reaching the domain', () => {
    expect(() => handler.execute('RegisterToActivity', { activityId: 'a', slotId: 's', registrationId: 'r', personName: 'x'.repeat(101) }, ADMIN))
      .toThrow(BadRequestError)
    expect(() => handler.execute('RecordSubCounterEntries', { subCounterId: 'sc', adults: -1, children: 0, families: 0 }, ADMIN))
      .toThrow(BadRequestError)
  })

  describe('entry counter: one group per click, click time bounded by the server', () => {
    const T = Date.UTC(2026, 6, 4, 14, 32)
    const MINUTE = 60_000
    let resetAt: number | null
    let seq: number

    beforeEach(() => {
      resetAt = null
      seq = 0
      handler = new FestCommandHandler(projection, { editionDays: () => editionDays, lastFestResetAt: () => resetAt }, () => new Date(T).toISOString())
    })

    const run = (action: string, payload: unknown): void => {
      const { effects, ...event } = handler.execute(action, payload, ADMIN)
      seq++
      store.append({ ...event, id: `cmd-${seq}` }, effects)
    }
    const record = (entryId: string, recordedAt: number, adults = 2, children = 1): void =>
      run('RecordEntry', { entryId, adults, children, recordedAt })
    const entries = () => projection.rebuild().entries

    it('RecordEntry adds the group to the projected entries', () => {
      record('e-1', T)
      expect(entries()).toEqual([{ id: 'e-1', adults: 2, children: 1, recordedAt: T }])
    })

    it('refuses an empty group and counts out of range; a non-integer count is a bad request', () => {
      expect(() => record('e-1', T, 0, 0)).toThrow('An entry counts at least one person')
      expect(() => record('e-1', T, 100, 0)).toThrow('Counts must be integers from 0 to 99')
      expect(() => record('e-1', T, 1.5, 0)).toThrow(BadRequestError)
      expect(() => record('e-1', T, 1.5, 0)).toThrow('bad-request')
      expect(entries()).toEqual([])
    })

    it('a phone 2 hours ahead: the entry counts at the server time; 4 minutes ahead is kept', () => {
      record('ahead', T + 120 * MINUTE)
      record('close', T + 4 * MINUTE)
      expect(entries().map(e => [e.id, e.recordedAt])).toEqual([['ahead', T], ['close', T + 4 * MINUTE]])
    })

    it('a click before the last fest reset is refused and nothing is stored', () => {
      const R = T - 30 * MINUTE
      resetAt = R
      expect(() => record('stale', R - 1)).toThrow('Entry recorded before the last reset')
      expect(store.replayModule('fest')).toEqual([])
      record('fresh', R)
      expect(entries().map(e => e.id)).toEqual(['fresh'])
    })

    it('another command carrying a known entryId is refused', () => {
      record('e-1', T)
      expect(() => record('e-1', T + MINUTE, 1, 0)).toThrow('Entry already exists')
      expect(entries()).toHaveLength(1)
    })

    it('two successive corrections: the last one arrived wins', () => {
      record('e-1', T)
      run('CorrectEntry', { entryId: 'e-1', adults: 3, children: 0 })
      run('CorrectEntry', { entryId: 'e-1', adults: 1, children: 4 })
      expect(entries()).toEqual([{ id: 'e-1', adults: 1, children: 4, recordedAt: T }])
    })

    it('a deleted entry can no longer be corrected nor deleted', () => {
      record('e-1', T)
      run('DeleteEntry', { entryId: 'e-1' })
      expect(entries()).toEqual([])
      expect(() => run('CorrectEntry', { entryId: 'e-1', adults: 1, children: 0 })).toThrow('Entry not found')
      expect(() => run('DeleteEntry', { entryId: 'e-1' })).toThrow('Entry not found')
    })
  })

  describe('registrations: names outside the journal, waitlist, automatic promotion', () => {
    const NOW = '2026-07-04T13:10:00.000Z'
    let dbPath: string
    let seq: number

    beforeEach(() => {
      dbPath = join(tmpdir(), `ludinator-fest-${crypto.randomUUID()}.db`)
      store = new EventStore(dbPath)
      projection = new FestProjection(store)
      handler = new FestCommandHandler(projection, { editionDays: () => editionDays, lastFestResetAt: () => null }, () => NOW)
      seq = 0
    })

    afterEach(() => {
      rmSync(dbPath, { force: true })
    })

    /** What the dispatcher does: the event and its effects, in one append (replay order = seq). */
    const run = (action: string, payload: unknown): void => {
      const { effects, ...event } = handler.execute(action, payload, ADMIN)
      seq++
      store.append({ ...event, id: `cmd-${seq}`, occurredAt: `2026-07-04T12:00:${String(seq).padStart(2, '0')}.000Z` }, effects)
    }

    const tournoi = (max: number | null): { activityId: string; slotId: string } => {
      run('CreateActivity', { name: 'Tournoi' })
      const activityId = projection.rebuild().activities[0].id
      run('AddSlotToActivity', { activityId, day: 'samedi', startTime: '15:00', endTime: '17:00', max })
      return { activityId, slotId: projection.rebuild().activities[0].slots[0].id }
    }

    const register = (ids: { activityId: string; slotId: string }, registrationId: string, personName: string): void =>
      run('RegisterToActivity', { ...ids, registrationId, personName })

    const people = () => projection.rebuild().activities[0].slots[0].registrations
      .map(r => ({ name: r.personName, waitlisted: r.waitlisted, rank: r.rank, promotedAt: r.promotedAt }))

    it('max 2: Tom leaves, Inès is promoted at the time of the command, Noé moves up to rank 1', () => {
      const ids = tournoi(2)
      register(ids, 'lea', 'Léa')
      register(ids, 'tom', 'Tom')
      register(ids, 'ines', 'Inès')
      register(ids, 'noe', 'Noé')
      expect(people()).toEqual([
        { name: 'Léa', waitlisted: false, rank: null, promotedAt: null },
        { name: 'Tom', waitlisted: false, rank: null, promotedAt: null },
        { name: 'Inès', waitlisted: true, rank: 1, promotedAt: null },
        { name: 'Noé', waitlisted: true, rank: 2, promotedAt: null },
      ])

      run('CancelRegistration', { ...ids, registrationId: 'tom' })
      expect(people()).toEqual([
        { name: 'Léa', waitlisted: false, rank: null, promotedAt: null },
        { name: 'Inès', waitlisted: false, rank: null, promotedAt: NOW },
        { name: 'Noé', waitlisted: true, rank: 1, promotedAt: null },
      ])
      const slot = projection.rebuild().activities[0].slots[0]
      expect([slot.registeredCount, slot.waitlistCount]).toEqual([2, 1])
      expect(store.personNames().has('tom')).toBe(false)
    })

    it('a waitlisted person leaving promotes nobody', () => {
      const ids = tournoi(2)
      register(ids, 'lea', 'Léa')
      register(ids, 'tom', 'Tom')
      register(ids, 'ines', 'Inès')
      register(ids, 'noe', 'Noé')
      run('CancelRegistration', { ...ids, registrationId: 'ines' })
      expect(people()).toEqual([
        { name: 'Léa', waitlisted: false, rank: null, promotedAt: null },
        { name: 'Tom', waitlisted: false, rank: null, promotedAt: null },
        { name: 'Noé', waitlisted: true, rank: 1, promotedAt: null },
      ])
    })

    it('without a max, everybody is registered', () => {
      const ids = tournoi(null)
      for (let i = 0; i < 5; i++) register(ids, `r-${i}`, `P${i}`)
      expect(people().every(p => !p.waitlisted && p.rank === null)).toBe(true)
    })

    it('« Annuler » after a promotion registers the person again, last on the waitlist', () => {
      const ids = tournoi(2)
      register(ids, 'lea', 'Léa')
      register(ids, 'tom', 'Tom')
      register(ids, 'ines', 'Inès')
      register(ids, 'noe', 'Noé')
      run('CancelRegistration', { ...ids, registrationId: 'tom' })
      register(ids, 'tom-again', 'Tom')
      expect(people()).toEqual([
        { name: 'Léa', waitlisted: false, rank: null, promotedAt: null },
        { name: 'Inès', waitlisted: false, rank: null, promotedAt: NOW },
        { name: 'Noé', waitlisted: true, rank: 1, promotedAt: null },
        { name: 'Tom', waitlisted: true, rank: 2, promotedAt: null },
      ])
    })

    it('a cancel aimed at the wrong slot is refused and keeps the name of the registration elsewhere', () => {
      const ids = tournoi(null)
      register(ids, 'lea', 'Léa')
      run('CreateActivity', { name: 'Quiz' })
      const quiz = projection.rebuild().activities[1].id
      run('AddSlotToActivity', { activityId: quiz, day: 'samedi', startTime: '10:00', endTime: '11:00' })
      const quizSlot = projection.rebuild().activities[1].slots[0].id
      const before = store.replayModule('fest').length
      expect(() => handler.execute('CancelRegistration', { activityId: quiz, slotId: quizSlot, registrationId: 'lea' }, ADMIN))
        .toThrow('Registration not found')
      expect(store.replayModule('fest')).toHaveLength(before)
      expect(store.personNames().get('lea')).toBe('Léa')
      expect(people()[0].name).toBe('Léa')
    })

    it('UpdateRegistration corrects the name in the registry only', () => {
      const ids = tournoi(null)
      register(ids, 'lea', 'Léa')
      run('UpdateRegistration', { ...ids, registrationId: 'lea', personName: 'Léana' })
      expect(people()[0].name).toBe('Léana')
    })

    it('no stored event contains a name; the projected state shows it', () => {
      const ids = tournoi(1)
      register(ids, 'lea', 'Léa')
      register(ids, 'tom', 'Tom')
      run('UpdateRegistration', { ...ids, registrationId: 'lea', personName: 'Léa' })
      run('UpdateActivityName', { activityId: ids.activityId, name: 'Tournoi 2' })
      run('CancelRegistration', { ...ids, registrationId: 'tom' })

      const db = new Database(dbPath, { readonly: true })
      const rows = db.query(`SELECT id FROM events WHERE payload LIKE '%Léa%'`).all()
      db.close()
      expect(rows).toHaveLength(0)
      expect(projection.rebuild().activities[0].slots[0].registrations[0].personName).toBe('Léa')
    })

    it('a registrationId already known is refused, wherever it is', () => {
      const ids = tournoi(null)
      register(ids, 'lea', 'Léa')
      expect(() => handler.execute('RegisterToActivity', { ...ids, registrationId: 'lea', personName: 'Tom' }, ADMIN))
        .toThrow('Registration already exists')
      run('CreateActivity', { name: 'Quiz' })
      const quiz = projection.rebuild().activities[1].id
      run('AddSlotToActivity', { activityId: quiz, day: 'samedi', startTime: '10:00', endTime: '11:00' })
      const quizSlot = projection.rebuild().activities[1].slots[0].id
      expect(() => handler.execute('RegisterToActivity', { activityId: quiz, slotId: quizSlot, registrationId: 'lea', personName: 'Tom' }, ADMIN))
        .toThrow('Registration already exists')
      expect(store.personNames().get('lea')).toBe('Léa')
    })

    it('the same command replayed (same id) is an idempotent success: one registration, one name', async () => {
      const ids = tournoi(null)
      const dispatcher = new CommandDispatcher(store)
      const sent: string[] = []
      const ws = { send: (m: string) => { sent.push(m) } }
      const command = { id: 'queued-1', module: 'fest', action: 'RegisterToActivity', payload: { ...ids, registrationId: 'lea', personName: 'Léa' } }
      await dispatcher.handle(ws, command, [], ADMIN)
      await dispatcher.handle(ws, command, [], ADMIN)
      expect(sent.map(m => JSON.parse(m))).toEqual([{ id: 'queued-1', ok: true }, { id: 'queued-1', ok: true, duplicate: true }])
      expect(projection.rebuild().activities[0].slots[0].registrations).toHaveLength(1)
      expect([...store.personNames().entries()]).toEqual([['lea', 'Léa']])
    })

    it('a payload without registrationId is a bad request', () => {
      const ids = tournoi(null)
      expect(() => handler.execute('RegisterToActivity', { ...ids, personName: 'Léa' }, ADMIN)).toThrow('bad-request')
    })

    it('an old log with personName in the snapshot replays with personName null, and keeps working', () => {
      const slot = { id: 's-old', activityId: 'a-old', window: { day: 'saturday', startTime: '10:00', endTime: '12:00' }, minParticipants: null, maxParticipants: 1, registrations: [{ id: 'r-old', slotId: 's-old', personName: 'Léa', waitlisted: false }] }
      store.append({ id: 'old1', module: 'fest', type: 'ActivityCreated', aggregateId: 'a-old', payload: { id: 'a-old', name: 'Quiz', location: null, slots: [] }, occurredAt: '2024-01-01T00:00:00.000Z' })
      store.append({ id: 'old2', module: 'fest', type: 'RegistrationAdded', aggregateId: 'a-old', payload: { id: 'a-old', name: 'Quiz', location: null, slots: [slot] }, occurredAt: '2024-01-01T00:00:01.000Z' })
      expect(projection.rebuild().activities[0].slots[0].registrations[0].personName).toBeNull()

      const event = handler.execute('RegisterToActivity', { activityId: 'a-old', slotId: 's-old', registrationId: 'r-new', personName: 'Tom' }, ADMIN)
      expect(JSON.stringify(event.payload)).not.toContain('Léa')
      expect((event.payload as { slots: { registrations: { id: string; waitlisted: boolean }[] }[] }).slots[0].registrations)
        .toEqual([{ id: 'r-old', slotId: 's-old', waitlisted: false, promotedAt: null }, { id: 'r-new', slotId: 's-old', waitlisted: true, promotedAt: null }])
    })
  })

  describe('activity configuration: location, slots, erasing names', () => {
    const NOW = '2026-07-04T13:10:00.000Z'
    let seq: number

    beforeEach(() => {
      handler = new FestCommandHandler(projection, { editionDays: () => editionDays, lastFestResetAt: () => null }, () => NOW)
      seq = 0
    })

    const run = (action: string, payload: unknown) => {
      const { effects, ...event } = handler.execute(action, payload, ADMIN)
      seq++
      store.append({ ...event, id: `cfg-${seq}`, occurredAt: `2026-07-04T12:00:${String(seq).padStart(2, '0')}.000Z` }, effects)
      return event
    }

    const tournoi = (max: number | null) => {
      run('CreateActivity', { name: 'Tournoi' })
      const activityId = projection.rebuild().activities[0].id
      run('AddSlotToActivity', { activityId, day: 'samedi', startTime: '15:00', endTime: '17:00', max })
      return { activityId, slotId: projection.rebuild().activities[0].slots[0].id }
    }
    const reg = (ids: { activityId: string; slotId: string }, registrationId: string, personName: string) =>
      run('RegisterToActivity', { ...ids, registrationId, personName })
    const slot = () => projection.rebuild().activities[0].slots[0]
    const edit = (ids: { activityId: string; slotId: string }, over: Record<string, unknown>) =>
      run('UpdateSlotInActivity', { ...ids, day: 'samedi', startTime: '15:00', endTime: '17:00', min: null, max: 2, ...over })

    it('CreateActivity keeps the location', () => {
      run('CreateActivity', { name: 'Tournoi', location: ' Grande tente ' })
      expect(projection.rebuild().activities[0].location).toBe('Grande tente')
    })

    it('CreateActivity: an empty location becomes null, a 121-character one is refused', () => {
      run('CreateActivity', { name: 'Quiz', location: '  ' })
      expect(projection.rebuild().activities[0].location).toBeNull()
      expect(() => handler.execute('CreateActivity', { name: 'Quiz', location: 'x'.repeat(121) }, ADMIN)).toThrow()
    })

    it('UpdateActivityLocation changes the location', () => {
      const ids = tournoi(null)
      run('UpdateActivityLocation', { activityId: ids.activityId, location: 'Salle B' })
      expect(projection.rebuild().activities[0].location).toBe('Salle B')
      run('UpdateActivityLocation', { activityId: ids.activityId, location: '' })
      expect(projection.rebuild().activities[0].location).toBeNull()
    })

    it('max 2 with 2 registered and 1 waiting: raising to 3 promotes, removing the max promotes everybody', () => {
      const ids = tournoi(2)
      reg(ids, 'a', 'Ana'); reg(ids, 'b', 'Bob'); reg(ids, 'c', 'Cléo'); reg(ids, 'd', 'Dan')
      edit(ids, { max: 3 })
      expect(slot().registrations.map(r => [r.personName, r.waitlisted])).toEqual([['Ana', false], ['Bob', false], ['Cléo', false], ['Dan', true]])
      expect(slot().registrations[2].promotedAt).toBe(NOW)
      edit(ids, { max: null })
      expect(slot().registrations.every(r => !r.waitlisted)).toBe(true)
      expect(slot().registeredCount).toBe(4)
    })

    it('a max below the registered count is refused and the state is unchanged', () => {
      const ids = tournoi(2)
      reg(ids, 'a', 'Ana'); reg(ids, 'b', 'Bob'); reg(ids, 'c', 'Cléo')
      const before = JSON.stringify(projection.rebuild())
      expect(() => edit(ids, { max: 1 })).toThrow('max below registered count')
      expect(JSON.stringify(projection.rebuild())).toBe(before)
    })

    it('refuses a day outside the festival, and bounds that are not whole numbers >= 1 or min above max', () => {
      const ids = tournoi(null)
      expect(() => edit(ids, { day: 'lundi' })).toThrow()
      expect(() => edit(ids, { max: 0 })).toThrow()
      expect(() => edit(ids, { min: 1.5 })).toThrow()
      expect(() => edit(ids, { min: 5, max: 3 })).toThrow()
      expect(() => handler.execute('AddSlotToActivity', { activityId: ids.activityId, day: 'samedi', startTime: '10:00', endTime: '11:00', min: 5, max: 3 }, ADMIN)).toThrow()
      expect(slot().window.day).toBe('samedi')
    })

    it('changes the window of a slot', () => {
      const ids = tournoi(null)
      edit(ids, { startTime: '16:00', endTime: '18:00', max: null })
      expect(slot().window).toEqual({ day: 'samedi', startTime: '16:00', endTime: '18:00' })
    })

    it('removing a slot deletes the names of its registrations only', () => {
      const ids = tournoi(null)
      reg(ids, 'a', 'Ana'); reg(ids, 'b', 'Bob')
      run('AddSlotToActivity', { activityId: ids.activityId, day: 'samedi', startTime: '18:00', endTime: '19:00' })
      const other = projection.rebuild().activities[0].slots[1].id
      reg({ activityId: ids.activityId, slotId: other }, 'z', 'Zoé')
      run('RemoveSlotFromActivity', { ...ids, registrationIds: ['a', 'b'] })
      expect(projection.rebuild().activities[0].slots).toHaveLength(1)
      expect([...store.personNames().entries()]).toEqual([['z', 'Zoé']])
    })

    it('a slot deletion decided before later registrations (replayed late) is refused and erases no name', () => {
      const ids = tournoi(null)
      const decided = { ...ids, registrationIds: [] } // the slot was empty when the admin deleted it
      reg(ids, 'a', 'Ana'); reg(ids, 'b', 'Bob')
      expect(() => run('RemoveSlotFromActivity', decided)).toThrow('Registrations changed')
      expect(slot().registrations.map(r => r.personName)).toEqual(['Ana', 'Bob'])
      expect(store.personNames().size).toBe(2)
    })

    it('an activity deletion decided before later registrations (replayed late) is refused and erases no name', () => {
      const ids = tournoi(null)
      reg(ids, 'a', 'Ana')
      const decided = { activityId: ids.activityId, registrationIds: ['a'] }
      reg(ids, 'b', 'Bob')
      expect(() => run('DeleteActivity', decided)).toThrow('Registrations changed')
      expect(projection.rebuild().activities).toHaveLength(1)
      expect(store.personNames().size).toBe(2)
    })

    it('deleting an activity deletes the names of all its registrations', () => {
      const ids = tournoi(null)
      reg(ids, 'a', 'Ana'); reg(ids, 'b', 'Bob')
      run('DeleteActivity', { activityId: ids.activityId, registrationIds: ['a', 'b'] })
      expect(store.personNames().size).toBe(0)
    })

    it('ErasePersonNames empties the registry; counters stay; later registrations are named again', () => {
      const ids = tournoi(1)
      reg(ids, 'a', 'Ana'); reg(ids, 'b', 'Bob')
      const event = run('ErasePersonNames', {})
      expect(event.aggregateId).toBeNull()
      expect(event.payload).toEqual({})
      expect(slot().registrations.map(r => r.personName)).toEqual([null, null])
      expect(slot().registeredCount).toBe(1)
      expect(slot().waitlistCount).toBe(1)
      reg(ids, 'c', 'Cléo')
      expect(slot().registrations.map(r => r.personName)).toEqual([null, null, 'Cléo'])
    })

    it('no new event carries a participant name', () => {
      const ids = tournoi(1)
      reg(ids, 'a', 'Ana'); reg(ids, 'b', 'Bob')
      edit(ids, { max: 2 })
      run('ErasePersonNames', {})
      const log = JSON.stringify(store.replayModuleSinceLastReset('fest'))
      expect(log).not.toContain('Ana')
      expect(log).not.toContain('Bob')
    })
  })
})
