import { describe, expect, it } from 'vitest'
import { fixtureFest } from '../../../application/programme/fixtureFest'
import type { FestView, RegistrationView } from '../../../application/programme/FestView'
import { PendingRegistrations, queuedRegistrations, waitlistMessage, type PendingRegistration } from './pendingRegistrations'

const lea: PendingRegistration = { registrationId: 'r-new', activityId: 'tournoi', slotId: 'tournoi-sam-15', personName: 'Léa' }
const queued = (reg: PendingRegistration, action = 'RegisterToActivity', module = 'fest') => ({ module, action, payload: reg })

/** The fixture with `registration` added to the slot « Tournoi samedi ». */
function withRegistration(registration: Partial<RegistrationView> & { id: string }): FestView {
  const full: RegistrationView = { personName: null, waitlisted: false, rank: null, promotedAt: null, ...registration }
  return {
    ...fixtureFest,
    activities: fixtureFest.activities.map(a => a.id !== 'tournoi' ? a : {
      ...a,
      slots: a.slots.map(s => s.id !== 'tournoi-sam-15' ? s : { ...s, registrations: [...s.registrations, full] }),
    }),
  }
}

describe('queuedRegistrations', () => {
  it('keeps only the fest RegisterToActivity commands with a complete payload', () => {
    expect(queuedRegistrations([
      queued(lea),
      queued(lea, 'CancelRegistration'),
      queued(lea, 'RegisterToActivity', 'crew'),
      { module: 'fest', action: 'RegisterToActivity', payload: { registrationId: 'x' } },
      { module: 'fest', action: 'RegisterToActivity', payload: null },
    ])).toEqual([lea])
  })
})

describe('waitlistMessage', () => {
  it('writes the French ordinal', () => {
    expect(waitlistMessage({ personName: 'Léa', rank: 1, activityName: 'Tournoi', startTime: '15:00' }))
      .toBe("Léa est en liste d'attente (1re) pour Tournoi 15:00")
    expect(waitlistMessage({ personName: 'Tom', rank: 2, activityName: 'Quiz', startTime: '14:00' }))
      .toBe("Tom est en liste d'attente (2e) pour Quiz 14:00")
  })
})

describe('PendingRegistrations', () => {
  it('shows a queued registration until the state contains it', () => {
    const pending = new PendingRegistrations()
    pending.setView(fixtureFest)
    pending.setQueue([queued(lea)])
    expect(pending.rows()).toEqual([lea])
    pending.setView(withRegistration({ id: 'r-new', personName: 'Léa' }))
    expect(pending.rows()).toEqual([])
  })

  it('keeps an acknowledged registration until the state contains it (no flicker)', () => {
    const pending = new PendingRegistrations()
    pending.setView(fixtureFest)
    pending.track(lea)
    pending.setQueue([queued(lea)])
    pending.setQueue([]) // the ack removed it from the queue, the state is not there yet
    pending.acknowledged(lea)
    expect(pending.rows()).toEqual([lea])
    pending.setView(withRegistration({ id: 'r-new', personName: 'Léa' }))
    expect(pending.rows()).toEqual([])
    pending.setView(fixtureFest) // removed later by someone else: not shown again
    expect(pending.rows()).toEqual([])
  })

  it('notices once a tracked registration that arrives on the waitlist, then forgets it', () => {
    const pending = new PendingRegistrations()
    pending.track(lea)
    const waitlisted = withRegistration({ id: 'r-new', personName: 'Léa', waitlisted: true, rank: 1 })
    expect(pending.setView(waitlisted)).toEqual([{ personName: 'Léa', rank: 1, activityName: 'Tournoi', startTime: '15:00' }])
    expect(pending.setView(waitlisted)).toEqual([])
  })

  it('tracks the registrations found in the queue (sent before a reload)', () => {
    const pending = new PendingRegistrations()
    pending.setQueue([queued(lea)])
    pending.setQueue([])
    expect(pending.setView(withRegistration({ id: 'r-new', personName: null, waitlisted: true, rank: 3 })))
      .toEqual([{ personName: 'Léa', rank: 3, activityName: 'Tournoi', startTime: '15:00' }])
  })

  it('says nothing for a tracked registration accepted as registered', () => {
    const pending = new PendingRegistrations()
    pending.track(lea)
    expect(pending.setView(withRegistration({ id: 'r-new', personName: 'Léa' }))).toEqual([])
    // forgotten: a later move to the waitlist (never happens, nobody is demoted) would not be toasted
    expect(pending.setView(withRegistration({ id: 'r-new', personName: 'Léa', waitlisted: true, rank: 1 }))).toEqual([])
  })

  it('forgets a refused registration', () => {
    const pending = new PendingRegistrations()
    pending.track(lea)
    pending.acknowledged(lea)
    pending.rejected('r-new')
    expect(pending.rows()).toEqual([])
    expect(pending.setView(withRegistration({ id: 'r-new', personName: 'Léa', waitlisted: true, rank: 1 }))).toEqual([])
  })

  it('lists a registration once even when queued and acknowledged', () => {
    const pending = new PendingRegistrations()
    pending.acknowledged(lea)
    pending.setQueue([queued(lea)])
    expect(pending.rows()).toEqual([lea])
  })
})
