import { describe, expect, it } from 'vitest'
import { PendingChanges, queuedChanges, type PendingChange } from './pendingChanges'
import type { FestView } from '../../../application/programme/FestView'

const ref = { activityId: 'tournoi', slotId: 'tournoi-sam-15' }
const cancelNoe: PendingChange = { kind: 'cancel', registrationId: 'r-noe' }
const renameTom: PendingChange = { kind: 'update', registrationId: 'r-tom', personName: 'Marius' }
const cmd = (action: string, payload: unknown, module = 'fest') => ({ module, action, payload })
/** A projected state whose only slot holds these registrations (id → name). */
const viewWith = (registrations: Record<string, string | null>): FestView => ({
  activities: [{ id: 'tournoi', name: 'Tournoi', location: null, slots: [{
    id: 'tournoi-sam-15', day: '2026-07-04', startTime: '15:00', endTime: '17:00', min: null, max: null,
    registeredCount: Object.keys(registrations).length,
    registrations: Object.entries(registrations).map(([id, personName]) => ({ id, personName, waitlisted: false, rank: null })),
  }] }],
  entries: [],
} as unknown as FestView)

describe('queuedChanges', () => {
  it('keeps the fest CancelRegistration and UpdateRegistration commands with a complete payload, oldest first', () => {
    expect(queuedChanges([
      cmd('CancelRegistration', { ...ref, registrationId: 'r-noe' }),
      cmd('RegisterToActivity', { ...ref, registrationId: 'r-new', personName: 'Léa' }),
      cmd('UpdateRegistration', { ...ref, registrationId: 'r-tom', personName: 'Marius' }),
      cmd('CancelRegistration', { ...ref, registrationId: 'r-x' }, 'crew'),
      cmd('CancelRegistration', { ...ref }),
      cmd('UpdateRegistration', { ...ref, registrationId: 'r-tom' }),
      cmd('UpdateRegistration', null),
    ])).toEqual([cancelNoe, renameTom])
  })
})

describe('PendingChanges', () => {
  it('lists the queued changes, read again on every queue', () => {
    const changes = new PendingChanges()
    changes.setQueue([cmd('CancelRegistration', { ...ref, registrationId: 'r-noe' })])
    expect(changes.rows()).toEqual([cancelNoe])
    changes.setQueue([cmd('CancelRegistration', { ...ref, registrationId: 'r-noe' }), cmd('UpdateRegistration', { ...ref, registrationId: 'r-tom', personName: 'Marius' })])
    expect(changes.rows()).toEqual([cancelNoe, renameTom])
  })

  it('a change seen in the queue (after a reload) stays marked once it leaves the queue, until the next state', () => {
    const changes = new PendingChanges()
    changes.setView(viewWith({ 'r-noe': 'Noé' }))
    changes.setQueue([cmd('CancelRegistration', { ...ref, registrationId: 'r-noe' })])
    changes.setQueue([]) // acknowledged: the state is not there yet
    expect(changes.rows()).toEqual([cancelNoe])
    changes.setView(viewWith({}))
    expect(changes.rows()).toEqual([])
  })

  it('a change seen in the queue and refused goes at once', () => {
    const changes = new PendingChanges()
    changes.setQueue([cmd('UpdateRegistration', { ...ref, registrationId: 'r-tom', personName: 'Marius' })])
    changes.setQueue([])
    changes.rejected({ kind: 'update', registrationId: 'r-tom', personName: 'Marius' })
    expect(changes.rows()).toEqual([])
  })

  it('a change sent here, acknowledged, then refused is not kept by the queue it left', () => {
    const changes = new PendingChanges()
    changes.track(cancelNoe)
    changes.setQueue([cmd('CancelRegistration', { ...ref, registrationId: 'r-noe' })])
    changes.setQueue([])
    changes.rejected(cancelNoe)
    expect(changes.rows()).toEqual([])
  })

  it('a change leaving the queue that the last state already has goes at once (duplicate ack, no state follows)', () => {
    const changes = new PendingChanges()
    changes.setQueue([cmd('UpdateRegistration', { ...ref, registrationId: 'r-tom', personName: 'Marius' })])
    changes.setView(viewWith({ 'r-tom': 'Marius' }))
    changes.setQueue([])
    expect(changes.rows()).toEqual([])
  })

  it('a change sent here shows at once, without waiting for the queue to be read again', () => {
    const changes = new PendingChanges()
    changes.track(renameTom)
    expect(changes.rows()).toEqual([renameTom])
    changes.setQueue([cmd('UpdateRegistration', { ...ref, registrationId: 'r-tom', personName: 'Marius' })])
    expect(changes.rows()).toEqual([renameTom]) // once, not twice
  })

  it('an acknowledged change stays until the next state (no flicker), then goes', () => {
    const changes = new PendingChanges()
    changes.track(cancelNoe)
    changes.setView(viewWith({ 'r-noe': 'Noé' }))
    expect(changes.rows()).toEqual([cancelNoe]) // a state before the ack does not count
    changes.acknowledged(cancelNoe)
    expect(changes.rows()).toEqual([cancelNoe])
    changes.setView(viewWith({}))
    expect(changes.rows()).toEqual([])
  })

  it('a refused change goes at once', () => {
    const changes = new PendingChanges()
    changes.track(cancelNoe)
    changes.rejected(cancelNoe)
    expect(changes.rows()).toEqual([])
  })

  it('the latest name of the same registration wins', () => {
    const changes = new PendingChanges()
    changes.setQueue([cmd('UpdateRegistration', { ...ref, registrationId: 'r-tom', personName: 'Thomas' })])
    changes.track(renameTom)
    expect(changes.rows()).toEqual([renameTom])
  })

  it('an ack after the state that already has the change (duplicate ack, no state follows) clears the row at once', () => {
    const changes = new PendingChanges()
    changes.track(renameTom)
    changes.track(cancelNoe)
    // Connection lost before the acks; on reconnection the snapshot already has both changes…
    changes.setView(viewWith({ 'r-tom': 'Marius' }))
    // …then the replays are acknowledged as duplicates, and no state follows.
    changes.acknowledged(renameTom)
    changes.acknowledged(cancelNoe)
    expect(changes.rows()).toEqual([])
  })

  it('an ack before the state still waits for it, even if an older state happened to show the same name', () => {
    const changes = new PendingChanges()
    changes.track(renameTom)
    changes.acknowledged(renameTom) // no state seen yet: nothing is known about the view
    expect(changes.rows()).toEqual([renameTom])
  })
})
