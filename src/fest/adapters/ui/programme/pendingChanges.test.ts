import { describe, expect, it } from 'vitest'
import { PendingChanges, queuedChanges, type PendingChange } from './pendingChanges'

const ref = { activityId: 'tournoi', slotId: 'tournoi-sam-15' }
const cancelNoe: PendingChange = { kind: 'cancel', registrationId: 'r-noe' }
const renameTom: PendingChange = { kind: 'update', registrationId: 'r-tom', personName: 'Marius' }
const cmd = (action: string, payload: unknown, module = 'fest') => ({ module, action, payload })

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
    changes.setView()
    expect(changes.rows()).toEqual([cancelNoe]) // a state before the ack does not count
    changes.acknowledged(cancelNoe)
    expect(changes.rows()).toEqual([cancelNoe])
    changes.setView()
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
})
