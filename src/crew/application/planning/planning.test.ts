import { describe, it, expect } from 'vitest'
import { fixtureA } from './fixtureA'
import { toCrewView, type CrewView } from './CrewView'
import { knownDays, onlyFilledSlotsHidden, slotStatus, todoCount, type PlanningFilters } from './filters'
import { postSummary, postsView } from './postsView'
import { volunteersView } from './volunteersView'
import { deroule } from './deroule'
import { pickerGroups } from './picker'
import { parseVolunteerList } from './bulkAdd'

const none: PlanningFilters = { days: new Set(), todoOnly: false, search: '' }
const f = (p: Partial<PlanningFilters>): PlanningFilters => ({ ...none, ...p })

function withAssignment(view: CrewView, volunteerId: string, slotId: string): CrewView {
  return { ...view, schedule: { ...view.schedule!, assignments: [...view.schedule!.assignments, { id: 'x', volunteerId, slotId }] } }
}

describe('toCrewView', () => {
  it('defaults missing fields', () => {
    const v = toCrewView({ volunteers: [], posts: [{ id: 'p', name: 'P', minVolunteers: 1, slots: [] }], schedule: null })
    expect(v.posts[0].location).toBe('')
    expect(v.presences).toEqual({})
    expect(v.editionDays).toEqual([])
    expect(v.accountLinks).toEqual([])
    expect(toCrewView(undefined).posts).toEqual([])
  })
})

describe('slotStatus', () => {
  it('Bar samedi 18:00 with Léa', () => {
    expect(slotStatus(fixtureA, 'bar-sam-18')).toEqual({ assigned: 1, min: 3, complete: false, conflict: false })
  })
  it('flags conflict on both overlapping slots', () => {
    const v = withAssignment(fixtureA, 'max', 'bar-sam-18')
    expect(slotStatus(v, 'bar-sam-18').conflict).toBe(true)
    expect(slotStatus(v, 'accueil-sam').conflict).toBe(true)
    expect(slotStatus(v, 'bar-dim-14').conflict).toBe(false)
  })
})

describe('todoCount', () => {
  it('is 5 on fixture A', () => expect(todoCount(fixtureA, none)).toBe(5))
  it('applies days only', () => {
    expect(todoCount(fixtureA, f({ days: new Set(['samedi']) }))).toBe(2)
    expect(todoCount(fixtureA, f({ todoOnly: true, search: 'zzz', days: new Set(['dimanche']) }))).toBe(1)
  })
})

describe('postsView', () => {
  it('sorts posts by name and slots by day then time', () => {
    const v = postsView(fixtureA, none)
    expect(v.map((p) => p.post.name)).toEqual(['Accueil', 'Bar', 'Cuisine', 'Montage', 'Parking'])
    expect(v[1].slots.map((s) => s.slotId)).toEqual(['bar-sam-16', 'bar-sam-18', 'bar-dim-14'])
    expect(v[1].post).toEqual({ id: 'bar', name: 'Bar', min: 3, location: 'Grande salle' })
    expect(v[1].slots[1]).toEqual({
      slotId: 'bar-sam-18', day: 'samedi', startTime: '18:00', endTime: '20:00', names: ['Léa'],
      status: { assigned: 1, min: 3, complete: false, conflict: false },
    })
  })
  it('todoOnly keeps incomplete slots and slotless posts, drops complete posts', () => {
    const v = postsView(fixtureA, f({ todoOnly: true }))
    expect(v.map((p) => p.post.name)).toEqual(['Bar', 'Montage', 'Parking'])
    expect(v[2].slots).toEqual([])
  })
  it('days filter excludes other days slots', () => {
    const v = postsView(fixtureA, f({ days: new Set(['samedi']) }))
    const bar = v.find((p) => p.post.id === 'bar')!
    expect(bar.slots.map((s) => s.slotId)).toEqual(['bar-sam-16', 'bar-sam-18'])
  })
  it('search matches post name or assignee, normalized', () => {
    expect(postsView(fixtureA, f({ search: 'LEA' })).map((p) => p.post.id)).toEqual(['bar'])
    expect(postsView(fixtureA, f({ search: 'monta' })).map((p) => p.post.id)).toEqual(['montage'])
  })
  it('postsView counts what is left to fill per post, whatever « À compléter » and the search hide', () => {
    const row = (filters: Partial<PlanningFilters>, id: string) =>
      postsView(fixtureA, { days: new Set(), todoOnly: false, search: '', ...filters }).find(r => r.post.id === id)!
    expect(row({}, 'bar')).toMatchObject({ todo: 3, missing: 8, hasSlots: true })
    expect(row({ todoOnly: true }, 'bar')).toMatchObject({ todo: 3, missing: 8 })
    expect(row({ days: new Set(['samedi']) }, 'bar')).toMatchObject({ todo: 2, missing: 5 })
    expect(row({ search: 'léa' }, 'bar')).toMatchObject({ todo: 3, missing: 8 })
    expect(row({}, 'parking')).toMatchObject({ todo: 0, missing: 0, hasSlots: false })
    expect(postSummary(row({}, 'bar'))).toBe('min 3 · 3 à compléter')
    expect(postSummary(row({}, 'accueil'))).toBe('min 1 · complet')
    expect(postSummary(row({}, 'parking'))).toBe('min 2')
  })
  it('an overstaffed slot does not make up for the people missing on another one', () => {
    const crowded = ['lea', 'tom', 'ines', 'paul', 'max'].map((volunteerId, i) => ({ id: `c${i}`, volunteerId, slotId: 'bar-sam-16' }))
    const v: CrewView = { ...fixtureA, schedule: { ...fixtureA.schedule!, assignments: crowded } }
    expect(postsView(v, none).find((p) => p.post.id === 'bar')).toMatchObject({ todo: 2, missing: 6 })
  })
})

describe('volunteersView', () => {
  it('sums hours on current windows', () => {
    const k = volunteersView(fixtureA, none).find((x) => x.id === 'karim')!
    expect(k.hours).toBe(6.5)
  })
  it('sorted by name, search by name only', () => {
    expect(volunteersView(fixtureA, none).map((x) => x.name)).toEqual(['Inès', 'Karim', 'Léa', 'Max', 'Paul', 'Tom'])
    expect(volunteersView(fixtureA, f({ search: 'ines' })).map((x) => x.id)).toEqual(['ines'])
    expect(volunteersView(fixtureA, f({ search: 'bar', todoOnly: true, days: new Set(['samedi']) }))).toEqual([])
  })
  it('presenceSummary', () => {
    const by = Object.fromEntries(volunteersView(fixtureA, none).map((x) => [x.id, x.presenceSummary]))
    expect(by.lea).toBe('Sam, Dim 10–18')
    expect(by.tom).toBe('Tous les jours')
    expect(by.paul).toBe('Ven, Sam 14–17, Dim')
  })
  it('presenceSummary edge cases', () => {
    const v: CrewView = { ...fixtureA, presences: {
      a: { vendredi: { kind: 'absent' }, samedi: { kind: 'absent' }, dimanche: { kind: 'absent' } },
      b: { samedi: { kind: 'range', from: '09:30', to: '18:00' } },
    }, volunteers: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] }
    const by = Object.fromEntries(volunteersView(v, none).map((x) => [x.id, x.presenceSummary]))
    expect(by.a).toBe('Absent·e')
    expect(by.b).toBe('Ven, Sam 9:30–18, Dim')
    expect(volunteersView({ ...v, editionDays: [], posts: [] }, none)[0].presenceSummary).toBe('Tous les jours')
  })
  it('conflict flag', () => {
    const v = withAssignment(fixtureA, 'max', 'bar-sam-18')
    const by = Object.fromEntries(volunteersView(v, none).map((x) => [x.id, x.conflict]))
    expect(by.max).toBe(true)
    expect(by.tom).toBe(false)
  })
})

describe('deroule', () => {
  it('groups by day then start time', () => {
    const d = deroule(fixtureA, none)
    expect(d.map((x) => x.day)).toEqual(['vendredi', 'samedi', 'dimanche'])
    expect(d[1].rows.map((r) => r.slotId)).toEqual(['cuisine-sam', 'bar-sam-16', 'bar-sam-18', 'accueil-sam'])
    expect(d[1].rows[2]).toEqual({ slotId: 'bar-sam-18', postName: 'Bar', startTime: '18:00', endTime: '20:00', location: 'Grande salle', names: ['Léa'] })
  })
  it('applies days, todoOnly and search', () => {
    expect(deroule(fixtureA, f({ days: new Set(['dimanche']) })).map((x) => x.day)).toEqual(['dimanche'])
    expect(deroule(fixtureA, f({ todoOnly: true })).flatMap((x) => x.rows.map((r) => r.slotId)).sort())
      .toEqual(['bar-dim-14', 'bar-sam-16', 'bar-sam-18', 'montage-ven-am', 'montage-ven-pm'])
    expect(deroule(fixtureA, f({ search: 'max' })).flatMap((x) => x.rows.map((r) => r.slotId))).toEqual(['accueil-sam'])
  })
})

describe('pickerGroups', () => {
  const g = pickerGroups(fixtureA, 'bar-sam-18')
  it('available sorted by hours then name', () => {
    expect(g.available).toEqual([
      { id: 'tom', name: 'Tom', hours: 2 },
      { id: 'ines', name: 'Inès', hours: 4 },
      { id: 'karim', name: 'Karim', hours: 6.5 },
    ])
  })
  it('busy with the overlapping slot', () => {
    expect(g.busy).toEqual([{ id: 'max', name: 'Max', reason: 'occupé·e : Accueil 18:00–22:00' }])
  })
  it('already assigned appears nowhere', () => {
    const all = [...g.available, ...g.unavailable, ...g.busy].map((x) => x.id)
    expect(all).not.toContain('lea')
  })
  it('Paul present 14:00-17:00 for a 16:00-18:00 slot', () => {
    const g16 = pickerGroups(fixtureA, 'bar-sam-16')
    expect(g16.unavailable).toEqual([{ id: 'paul', name: 'Paul', hours: 0, reason: '14:00–17:00 seulement' }])
  })
  it('absent reason, and busy wins over unavailable', () => {
    const v: CrewView = { ...fixtureA, presences: { ...fixtureA.presences, tom: { vendredi: { kind: 'absent' } } } }
    const absent = pickerGroups(v, 'montage-ven-pm')
    expect(absent.unavailable.find((x) => x.id === 'tom')).toEqual({ id: 'tom', name: 'Tom', hours: 2, reason: 'absent·e ce jour' })
    const vb: CrewView = { ...v, presences: { max: { samedi: { kind: 'absent' } } } }
    expect(pickerGroups(vb, 'bar-sam-18').busy.map((x) => x.id)).toEqual(['max'])
  })
})

describe('parseVolunteerList', () => {
  it('spec example', () => {
    expect(parseVolunteerList('Léa\n\n  léa \nTom', [])).toEqual({
      toCreate: ['Léa', 'Tom'], duplicates: 1, blankLines: 1, tooLong: [], summary: '2 nouveaux, 1 déjà présent, 1 ligne vide',
    })
  })
  it('existing name is a duplicate (accent-insensitive)', () => {
    const r = parseVolunteerList('zoe', ['Zoé'])
    expect(r.toCreate).toEqual([])
    expect(r.duplicates).toBe(1)
  })
  it('agreement and empty summaries', () => {
    expect(parseVolunteerList('A', []).summary).toBe('1 nouveau')
    expect(parseVolunteerList('A\nB\nb\nc\nC', ['c']).summary).toBe('2 nouveaux, 3 déjà présents')
    expect(parseVolunteerList('\n\n\n', []).summary).toBe('3 lignes vides')
    expect(parseVolunteerList('Z\n\n\n\n', []).summary).toBe('1 nouveau, 3 lignes vides')
    expect(parseVolunteerList('A', ['a']).summary).toBe('1 déjà présent')
  })
  it('R15: empty text has nothing to add, a trailing newline is not a blank line', () => {
    expect(parseVolunteerList('', [])).toEqual({ toCreate: [], duplicates: 0, blankLines: 0, tooLong: [], summary: 'Rien à ajouter' })
    expect(parseVolunteerList('Léa\nTom\n', [])).toEqual({
      toCreate: ['Léa', 'Tom'], duplicates: 0, blankLines: 0, tooLong: [], summary: '2 nouveaux',
    })
    expect(parseVolunteerList('Léa\n\nTom\n', []).blankLines).toBe(1)
  })
  it('flags each line over 100 characters (after trimming and collapsing spaces) and does not create it', () => {
    const long = 'a'.repeat(101)
    const r = parseVolunteerList(`Léa\n${long}\n  ${'b'.repeat(100)}  \n${'c'.repeat(50)}   ${'d'.repeat(49)}\n${long}`, [])
    expect(r.toCreate).toEqual(['Léa', 'b'.repeat(100), `${'c'.repeat(50)}   ${'d'.repeat(49)}`])
    expect(r.tooLong).toEqual([{ line: 2, name: long }, { line: 5, name: long }])
    expect(r.summary).toBe('3 nouveaux, 2 noms trop longs')
    expect(parseVolunteerList(` ${long} `, []).summary).toBe('1 nom trop long')
    expect(parseVolunteerList(` ${long} `, []).tooLong).toEqual([{ line: 1, name: long }])
  })
})

describe('onlyFilledSlotsHidden', () => {
  const filled: CrewView = { ...fixtureA, posts: fixtureA.posts.filter(p => !['bar', 'montage'].includes(p.id)) }
  const todo = f({ todoOnly: true })

  it('is true when « À compléter » alone hides slots that are all filled', () => {
    expect(onlyFilledSlotsHidden(filled, todo)).toBe(true)
    expect(onlyFilledSlotsHidden(filled, f({ todoOnly: true, search: '  ' }))).toBe(true)
  })
  it('is false with a slot under its minimum, or without any slot', () => {
    expect(onlyFilledSlotsHidden(fixtureA, todo)).toBe(false)
    expect(onlyFilledSlotsHidden({ ...fixtureA, posts: fixtureA.posts.filter(p => p.id === 'parking') }, todo)).toBe(false)
  })
  it('is false without « À compléter », or with a day or a search', () => {
    expect(onlyFilledSlotsHidden(filled, none)).toBe(false)
    expect(onlyFilledSlotsHidden(filled, f({ todoOnly: true, days: new Set(['samedi']) }))).toBe(false)
    expect(onlyFilledSlotsHidden(filled, f({ todoOnly: true, search: 'zzz' }))).toBe(false)
  })
})

describe('knownDays', () => {
  it('keeps the same set when every day still has a chip', () => {
    const days = new Set(['samedi'])
    expect(knownDays(fixtureA, days)).toBe(days)
  })

  it('drops the days that are no longer festival days', () => {
    const view: CrewView = { ...fixtureA, editionDays: ['2026-07-03', '2026-07-05'] }
    expect([...knownDays(view, new Set(['samedi', 'dimanche']))]).toEqual(['dimanche'])
  })
})
