import { describe, expect, it } from 'vitest'
import { countAnnouncement, countLabel, countOf, countTitle } from './counts'
import type { CrewView } from './CrewView'
import type { PlanningFilters } from './filters'
import { fixtureA } from './fixtureA'

const none: PlanningFilters = { days: new Set(), todoOnly: false, search: '' }
const todo: PlanningFilters = { ...none, todoOnly: true }

describe('countOf', () => {
  it('counts the posts shown, out of every post', () => {
    expect(countOf('posts', fixtureA, none)).toEqual({ shown: 5, total: 5 })
    expect(countOf('posts', fixtureA, todo)).toEqual({ shown: 3, total: 5 })
  })

  it('counts the volunteers the search keeps; days and « À compléter » do not apply', () => {
    expect(countOf('volunteers', fixtureA, { ...todo, days: new Set(['samedi']) })).toEqual({ shown: 6, total: 6 })
    expect(countOf('volunteers', fixtureA, { ...none, search: 'léa' })).toEqual({ shown: 1, total: 6 })
  })

  it('counts the slots shown in the Déroulé, without a total', () => {
    expect(countOf('deroule', fixtureA, none)).toEqual({ shown: 8, total: 8 })
    expect(countOf('deroule', fixtureA, { ...todo, days: new Set(['samedi']) })).toEqual({ shown: 2, total: 2 })
  })
})

describe('countAnnouncement', () => {
  const only = (...ids: string[]): CrewView => ({ ...fixtureA, posts: fixtureA.posts.filter(p => ids.includes(p.id)) })
  const filled = only('accueil', 'cuisine')

  it('says that every slot is filled when « À compléter » alone hides them all, even with a post without slot listed', () => {
    for (const view of [filled, only('accueil', 'cuisine', 'parking')]) {
      expect(countAnnouncement('posts', view, todo)).toBe('Tous les créneaux sont complets.')
      expect(countAnnouncement('deroule', view, todo)).toBe('Tous les créneaux sont complets.')
    }
  })

  it('says the count otherwise', () => {
    expect(countAnnouncement('posts', filled, none)).toBe('2 postes')
    expect(countAnnouncement('posts', filled, { ...todo, search: 'zzz' })).toBe('Aucun résultat')
    expect(countAnnouncement('deroule', filled, { ...todo, days: new Set(['samedi']) })).toBe('Aucun résultat')
    expect(countAnnouncement('posts', fixtureA, todo)).toBe('3 postes sur 5')
  })

  it('Bénévoles does not have that filter: it says its count', () => {
    expect(countAnnouncement('volunteers', filled, todo)).toBe('6 bénévoles')
  })
})

describe('countTitle', () => {
  it('says the number, and out of how many once something is hidden', () => {
    expect(countTitle({ shown: 5, total: 5 })).toBe('(5)')
    expect(countTitle({ shown: 3, total: 5 })).toBe('(3 sur 5)')
    expect(countTitle({ shown: 0, total: 0 })).toBe('(0)')
  })
})

describe('countLabel', () => {
  it.each([
    ['posts', 1, 5, '1 poste sur 5'], ['posts', 3, 5, '3 postes sur 5'], ['posts', 5, 5, '5 postes'], ['posts', 1, 1, '1 poste'],
    ['volunteers', 1, 6, '1 bénévole sur 6'], ['volunteers', 6, 6, '6 bénévoles'],
    ['deroule', 1, 1, '1 créneau'], ['deroule', 4, 4, '4 créneaux'],
    ['posts', 0, 5, 'Aucun résultat'], ['deroule', 0, 0, 'Aucun résultat'],
  ] as const)('%s %i of %i: « %s »', (list, shown, total, text) => {
    expect(countLabel(list, { shown, total })).toBe(text)
  })
})
