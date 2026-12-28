import { describe, expect, it } from 'vitest'
import { fixtureEditionDays, fixtureFest } from './fixtureFest'
import { programmeView, searchAnnouncement, slotlessActivities } from './programmeView'
import { toFestView } from './FestView'
import { withoutPendingFest } from './withoutPending'
import { changeRefusalMessage, festRefusalMessage, registrationRefusalMessage } from './festRefusals'

const none = { days: new Set<string>(), search: '' }
const before = new Date(2026, 6, 4, 8, 0)
const slotOf = (groups: ReturnType<typeof programmeView>, id: string) =>
  groups.flatMap(g => g.slots).find(s => s.slotId === id)!

describe('programmeView', () => {
  it('orders days and slots', () => {
    const groups = programmeView(fixtureFest, fixtureEditionDays, none, before)
    expect(groups.map(g => [g.day, g.date, g.label])).toEqual([
      ['samedi', '2026-07-04', 'samedi 4 juillet'],
      ['dimanche', '2026-07-05', 'dimanche 5 juillet'],
    ])
    expect(groups[0].slots.map(s => s.slotId)).toEqual(['crepes-sam-10', 'tournoi-sam-15'])
    expect(groups[1].slots.map(s => s.slotId)).toEqual(['quiz-dim-14', 'tournoi-dim-15'])
  })

  it('describes the fill and the warning', () => {
    const groups = programmeView(fixtureFest, fixtureEditionDays, none, before)
    expect(slotOf(groups, 'tournoi-sam-15')).toMatchObject({ fill: 'Complet · 2 en attente', full: true, warning: null, location: 'Grande tente' })
    expect(slotOf(groups, 'crepes-sam-10').fill).toBe('1 inscrit·e')
    expect(slotOf(groups, 'quiz-dim-14')).toMatchObject({ fill: '1 / 10', warning: 'il manque 3', full: false })
  })

  it('says Complet without waitlist and pluralises without max', () => {
    const view = toFestView({ activities: [{ id: 'a', name: 'A', slots: [
      { id: 's1', day: 'samedi', startTime: '10:00', endTime: '11:00', max: 1, registrations: [{ id: 'x', personName: 'X' }] },
      { id: 's2', day: 'samedi', startTime: '12:00', endTime: '13:00', registrations: [{ id: 'y' }, { id: 'z' }] },
    ] }] })
    const groups = programmeView(view, [], none, before)
    expect(slotOf(groups, 's1').fill).toBe('Complet')
    expect(slotOf(groups, 's2').fill).toBe('2 inscrit·es')
  })

  it('writes the person states', () => {
    const groups = programmeView(fixtureFest, fixtureEditionDays, none, before)
    const rows = slotOf(groups, 'tournoi-sam-15').people
    expect(rows.map(p => [p.name, p.state])).toEqual([
      ['Léa', 'inscrit·e'], ['Tom', 'inscrit·e'], ['Inès', 'en attente (1re)'], ['Noé', 'en attente (2e)'],
    ])
    expect(slotOf(groups, 'crepes-sam-10').people[0].state).toBe("monté·e de la liste d'attente à 10:05")
  })

  it('shows « Nom effacé » for an erased name', () => {
    const view = toFestView({ activities: [{ id: 'a', name: 'A', slots: [
      { id: 's', day: 'samedi', startTime: '10:00', endTime: '11:00', registrations: [{ id: 'x', personName: null }] },
    ] }] })
    expect(programmeView(view, [], none, before)[0].slots[0].people[0].name).toBe('Nom effacé')
  })

  it('searches a person without accents or case, keeping only matching rows', () => {
    const groups = programmeView(fixtureFest, fixtureEditionDays, { days: new Set(), search: 'ines' }, before)
    expect(groups.map(g => g.day)).toEqual(['samedi'])
    expect(groups[0].slots.map(s => s.slotId)).toEqual(['tournoi-sam-15'])
    expect(groups[0].slots[0].people.map(p => p.name)).toEqual(['Inès'])
  })

  it('searches an activity name, keeping all its slots and people', () => {
    const groups = programmeView(fixtureFest, fixtureEditionDays, { days: new Set(), search: 'TOURNOI' }, before)
    expect(groups.flatMap(g => g.slots.map(s => s.slotId))).toEqual(['tournoi-sam-15', 'tournoi-dim-15'])
    expect(groups[0].slots[0].people).toHaveLength(4)
  })

  it('a search matching only a name not sent yet keeps that slot, with that row only', () => {
    const pending = [
      { registrationId: 'p1', slotId: 'tournoi-dim-15', personName: 'Noé' },
      { registrationId: 'p2', slotId: 'tournoi-dim-15', personName: 'Jade' },
    ]
    const groups = programmeView(fixtureFest, fixtureEditionDays, { days: new Set(['dimanche']), search: 'noe' }, before, pending)
    expect(groups.flatMap(g => g.slots.map(s => s.slotId))).toEqual(['tournoi-dim-15'])
    expect(groups[0].slots[0].people).toEqual([])
    expect(groups[0].slots[0].pending).toEqual([{ registrationId: 'p1', name: 'Noé' }])
  })

  it('lists every name not sent yet on a slot when there is no search', () => {
    const pending = [{ registrationId: 'p1', slotId: 'tournoi-dim-15', personName: 'Jade' }]
    const groups = programmeView(fixtureFest, fixtureEditionDays, none, before, pending)
    expect(slotOf(groups, 'tournoi-dim-15').pending).toEqual([{ registrationId: 'p1', name: 'Jade' }])
    expect(slotOf(groups, 'quiz-dim-14').pending).toEqual([])
  })

  it('keeps a person whose cancellation is not sent yet, marked « cancel »', () => {
    const groups = programmeView(fixtureFest, fixtureEditionDays, none, before, [], [{ kind: 'cancel', registrationId: 'r-noe' }])
    const noe = slotOf(groups, 'tournoi-sam-15').people.find(p => p.registrationId === 'r-noe')
    expect(noe).toEqual({ registrationId: 'r-noe', name: 'Noé', state: 'en attente (2e)', toSend: 'cancel' })
    expect(slotOf(groups, 'tournoi-sam-15').people.find(p => p.registrationId === 'r-lea')!.toSend).toBeUndefined()
  })

  it('shows the new name of a correction not sent yet, marked « update », and the search finds it', () => {
    const changes = [{ kind: 'update' as const, registrationId: 'r-tom', personName: 'Marius' }]
    const all = programmeView(fixtureFest, fixtureEditionDays, none, before, [], changes)
    expect(slotOf(all, 'tournoi-sam-15').people.find(p => p.registrationId === 'r-tom'))
      .toEqual({ registrationId: 'r-tom', name: 'Marius', state: 'inscrit·e', toSend: 'update' })
    const found = programmeView(fixtureFest, fixtureEditionDays, { days: new Set(), search: 'marius' }, before, [], changes)
    expect(found.flatMap(g => g.slots.map(s => s.slotId))).toEqual(['tournoi-sam-15'])
    expect(found[0].slots[0].people.map(p => p.name)).toEqual(['Marius'])
    expect(programmeView(fixtureFest, fixtureEditionDays, { days: new Set(), search: 'tom' }, before, [], changes)).toEqual([])
  })

  it('a cancellation not sent yet wins over a correction of the same person', () => {
    const groups = programmeView(fixtureFest, fixtureEditionDays, none, before, [], [
      { kind: 'update', registrationId: 'r-tom', personName: 'Marius' }, { kind: 'cancel', registrationId: 'r-tom' },
    ])
    expect(slotOf(groups, 'tournoi-sam-15').people.find(p => p.registrationId === 'r-tom'))
      .toMatchObject({ name: 'Marius', toSend: 'cancel' })
  })

  it('filters by day', () => {
    const groups = programmeView(fixtureFest, fixtureEditionDays, { days: new Set(['dimanche']), search: '' }, before)
    expect(groups.map(g => g.day)).toEqual(['dimanche'])
  })

  it('marks past slots when the date is known', () => {
    const groups = programmeView(fixtureFest, fixtureEditionDays, none, new Date(2026, 6, 4, 12, 0))
    expect(slotOf(groups, 'crepes-sam-10').past).toBe(true)
    expect(slotOf(groups, 'tournoi-sam-15').past).toBe(false)
    expect(slotOf(groups, 'quiz-dim-14').past).toBe(false)
  })

  it('groups by day name without date and never past when no days are configured', () => {
    const groups = programmeView(fixtureFest, [], none, new Date(2030, 0, 1))
    expect(groups.map(g => [g.day, g.date, g.label])).toEqual([['samedi', null, 'samedi'], ['dimanche', null, 'dimanche']])
    expect(groups.flatMap(g => g.slots).some(s => s.past)).toBe(false)
  })

  it('keeps slots on a day outside the configured days', () => {
    const groups = programmeView(fixtureFest, ['2026-07-04'], none, before)
    expect(groups.map(g => g.day)).toEqual(['samedi', 'dimanche'])
    expect(groups[1].date).toBeNull()
  })
})

describe('slotlessActivities', () => {
  const concert = { id: 'concert', name: 'Concert', location: null, slots: [] }
  const view = { ...fixtureFest, activities: [...fixtureFest.activities, concert] }

  it('keeps only the activities without slot, whatever the chosen days', () => {
    expect(slotlessActivities(view, none)).toEqual([{ activityId: 'concert', name: 'Concert', location: null }])
    expect(slotlessActivities(view, { days: new Set(['samedi']), search: '' }).map(a => a.name)).toEqual(['Concert'])
    expect(slotlessActivities(fixtureFest, none)).toEqual([])
  })

  it('follows the search on the name only, without accents or case', () => {
    expect(slotlessActivities(view, { days: new Set(), search: 'CÔNC' })).toHaveLength(1)
    expect(slotlessActivities(view, { days: new Set(), search: 'léa' })).toEqual([])
  })

  it('sorts them by name, in French', () => {
    const named = (name: string) => ({ ...concert, id: name, name })
    const activities = ['Zumba', 'Échecs', 'Danse', 'Fanfare'].map(named)
    expect(slotlessActivities({ entries: [], activities }, none).map(a => a.name)).toEqual(['Danse', 'Échecs', 'Fanfare', 'Zumba'])
    expect(activities[0].name).toBe('Zumba') // the view is untouched
  })
})

describe('searchAnnouncement', () => {
  it('counts the slots, then the activities without slot', () => {
    expect(searchAnnouncement(1, 0)).toBe('1 créneau')
    expect(searchAnnouncement(2, 0)).toBe('2 créneaux')
    expect(searchAnnouncement(2, 1)).toBe('2 créneaux, 1 activité sans créneau')
    expect(searchAnnouncement(0, 1)).toBe('1 activité sans créneau')
    expect(searchAnnouncement(0, 2)).toBe('2 activités sans créneau')
  })

  it('says when nothing was found', () => {
    expect(searchAnnouncement(0, 0)).toBe('Aucun créneau ne correspond à ta recherche.')
  })
})

describe('toFestView', () => {
  it('tolerates old snapshots and missing fields', () => {
    expect(toFestView(undefined)).toEqual({ activities: [], entries: [] })
    const view = toFestView({ activities: [{ id: 'a', name: 'A', slots: [
      { id: 's', window: { day: 'samedi', startTime: '10:00', endTime: '11:00' }, minParticipants: 2, maxParticipants: 5 },
    ] }] })
    expect(view.activities[0].location).toBeNull()
    expect(view.activities[0].slots[0]).toMatchObject({
      activityId: 'a', day: 'samedi', startTime: '10:00', endTime: '11:00', min: 2, max: 5,
      registeredCount: 0, waitlistCount: 0, registrations: [],
    })
  })
})

describe('withoutPendingFest', () => {
  it('returns the same view when nothing is pending', () => {
    expect(withoutPendingFest(fixtureFest, {})).toBe(fixtureFest)
    expect(withoutPendingFest(fixtureFest, { activities: new Set(), slots: new Set() })).toBe(fixtureFest)
  })
  it('hides a pending activity and a pending slot', () => {
    expect(withoutPendingFest(fixtureFest, { activities: new Set(['quiz']) }).activities.map(a => a.id)).toEqual(['tournoi', 'crepes'])
    const view = withoutPendingFest(fixtureFest, { slots: new Set(['tournoi-dim-15']) })
    expect(view.activities[0].slots.map(s => s.id)).toEqual(['tournoi-sam-15'])
    expect(fixtureFest.activities[0].slots).toHaveLength(2)
  })
})

describe('festRefusalMessage', () => {
  const msg = (m: string) => festRefusalMessage(new Error(m))
  it('maps the codes', () => {
    expect(msg('forbidden')).toBeNull()
    expect(msg('Registration already exists')).toBeNull()
    expect(msg("Indique d'abord les jours du festival.")).toBe("Indique d'abord les jours du festival.")
    expect(msg('Ce jour ne fait pas partie du festival.')).toBe('Ce jour ne fait pas partie du festival.')
    expect(msg("Ce jour a encore 2 créneaux : supprime-les ou déplace-les d'abord.")).toContain('Ce jour a encore 2')
    expect(msg('max below registered count')).toBe("Le maximum ne peut pas être inférieur au nombre d'inscrit·es.")
    expect(msg('Activity not found: x')).toBe("Cet élément n'existe plus.")
    expect(msg('not found')).toBe("Cet élément n'existe plus.")
    expect(msg('offline')).toBe('Hors ligne : réessaie une fois reconnecté·e.')
    expect(msg('connection-lost')).toBe('Connexion perdue, réessaie.')
    expect(msg('Registrations changed since the deletion was decided')).toBe("Les inscriptions ont changé entre-temps.")
    expect(msg('boom')).toBe('Action impossible.')
    expect(festRefusalMessage('forbidden')).toBeNull()
  })
})

describe('registrationRefusalMessage', () => {
  it('names the person, then the reason as one sentence', () => {
    expect(registrationRefusalMessage('Léa', new Error('Slot not found: s-1'))).toBe("Léa non inscrit·e : cet élément n'existe plus.")
    expect(registrationRefusalMessage('Léa', new Error('boom'))).toBe('Léa non inscrit·e : action impossible.')
  })

  it('keeps a refusal that needs no message silent', () => {
    expect(registrationRefusalMessage('Léa', new Error('forbidden'))).toBeNull()
    expect(registrationRefusalMessage('Léa', new Error('Registration already exists'))).toBeNull()
  })

  it('without a name, falls back to the plain refusal message', () => {
    expect(registrationRefusalMessage(null, new Error('Slot not found: s-1'))).toBe("Cet élément n'existe plus.")
    expect(registrationRefusalMessage('  ', new Error('Slot not found: s-1'))).toBe("Cet élément n'existe plus.")
  })
})

describe('changeRefusalMessage', () => {
  it('names the person: « non désinscrit·e » for a cancellation, « non corrigé·e » for a correction', () => {
    expect(changeRefusalMessage('cancel', 'Noé', new Error('Registration not found: r-1'))).toBe("Noé non désinscrit·e : cet élément n'existe plus.")
    expect(changeRefusalMessage('update', 'Noé', new Error('boom'))).toBe('Noé non corrigé·e : action impossible.')
  })

  it('without a name, the reason alone; silent when the refusal needs no message', () => {
    expect(changeRefusalMessage('cancel', null, new Error('Registration not found: r-1'))).toBe("Cet élément n'existe plus.")
    expect(changeRefusalMessage('update', 'Noé', new Error('forbidden'))).toBeNull()
  })
})
