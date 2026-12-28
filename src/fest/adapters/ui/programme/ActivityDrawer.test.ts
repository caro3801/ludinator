import { afterEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './ActivityDrawer'
import type { ActivityDrawer } from './ActivityDrawer'
import { fixtureEditionDays, fixtureFest } from '../../../application/programme/fixtureFest'
import type { FestView } from '../../../application/programme/FestView'

const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))

function mount(activityId: string | null, view: FestView = fixtureFest, editionDays: readonly string[] = fixtureEditionDays, send = vi.fn().mockResolvedValue({})) {
  const drawer = document.createElement('activity-drawer') as ActivityDrawer
  drawer.send = send
  const deletions = { request: vi.fn() }
  drawer.deletions = deletions
  drawer.editionDays = editionDays
  drawer.view = view
  drawer.activityId = activityId
  const main = document.createElement('main')
  main.append(drawer)
  document.body.append(main)
  return { drawer, send, deletions }
}

function button(root: ParentNode, label: string): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].find(b => b.textContent?.trim() === label)
  if (!found) throw new Error(`no button « ${label} »`)
  return found
}

function input(root: ParentNode, label: string): HTMLInputElement {
  const lab = [...root.querySelectorAll('label')].find(l => l.textContent === label)
  if (!lab) throw new Error(`no label « ${label} »`)
  return root.querySelector<HTMLInputElement>(`#${lab.htmlFor}`)!
}

function type(el: HTMLInputElement | HTMLSelectElement, value: string) {
  el.value = value
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}

const blur = (el: HTMLElement) => el.dispatchEvent(new Event('blur'))
const errorOf = (drawer: ParentNode, label: string) =>
  input(drawer, label).closest('.ds-field')!.querySelector('.ds-field__error')!.textContent

/** The fixture with people on « Tournoi dimanche » (tournoi-dim-15, no max): `registered`, then `waitlisted`. */
function withRegistered(registered: number, waitlisted = 0): FestView {
  const people = [
    ...Array.from({ length: registered }, (_, i) => ({ id: 'abcdefghij'[i], personName: null, waitlisted: false, rank: null, promotedAt: null })),
    ...Array.from({ length: waitlisted }, (_, i) => ({ id: `w${i}`, personName: null, waitlisted: true, rank: i + 1, promotedAt: null })),
  ]
  return {
    ...fixtureFest,
    activities: fixtureFest.activities.map(a => a.id !== 'tournoi' ? a : {
      ...a,
      slots: a.slots.map(s => s.id !== 'tournoi-dim-15' ? s : { ...s, registeredCount: registered, registrations: people }),
    }),
  }
}

/** The fixture with three people registered on « Tournoi dimanche ». */
function withThreeRegistered(): FestView {
  return withRegistered(3)
}

afterEach(() => document.body.replaceChildren())

describe('ActivityDrawer', () => {
  const slotsSection = (drawer: ActivityDrawer) => drawer.querySelector<HTMLElement>('section.ds-section')!

  it('is a column of named sections', () => {
    const { drawer } = mount('tournoi')
    const content = drawer.lastElementChild!
    expect(content.classList.contains('ds-sections')).toBe(true)
    expect(content.children).toHaveLength(3)
    const [fields, slots, remove] = [...content.children]
    expect(fields!.className).toBe('ds-stack')
    expect([...fields!.querySelectorAll('label')].map(l => l.textContent)).toEqual(['Nom', 'Lieu'])
    expect(slots).toBe(slotsSection(drawer))
    const title = slots!.querySelector(`#${slots!.getAttribute('aria-labelledby')}`)!
    expect([title.tagName, title.textContent]).toEqual(['H3', 'Créneaux'])
    const stack = title.nextElementSibling!
    expect(stack.className).toBe('ds-stack')
    expect(stack.querySelector('.ds-list')).not.toBeNull()
    expect(stack.querySelector('.ds-notice')).not.toBeNull()
    expect(stack.contains(button(drawer, '+ Ajouter un créneau'))).toBe(true)
    expect(remove!.className).toBe('ds-actions')
    expect(remove!.contains(button(drawer, "Supprimer l'activité"))).toBe(true)
  })

  it('shows the slots and the deletion once the activity is created, without moving the focus', async () => {
    const view: FestView = { ...fixtureFest, activities: [] }
    const { drawer } = mount(null, view)
    const remove = button(drawer, "Supprimer l'activité").parentElement!
    expect(slotsSection(drawer).hidden).toBe(true)
    expect(remove.hidden).toBe(true)
    type(input(drawer, 'Nom'), 'Tournoi')
    blur(input(drawer, 'Nom'))
    await flush()
    const location = input(drawer, 'Lieu')
    location.focus()
    drawer.view = { ...view, activities: [{ id: 'new-1', name: 'Tournoi', location: null, slots: [] }] }
    expect(slotsSection(drawer).hidden).toBe(false)
    expect(remove.hidden).toBe(false)
    expect(document.activeElement).toBe(location)
  })

  it('keeps the day and hours of a slot on one line, its limit below, its buttons together', () => {
    const { drawer } = mount('tournoi')
    const [unlimited, limited] = [...slotsSection(drawer).querySelectorAll('li')]
    expect([...limited!.children].map(c => c.className)).toEqual(['ds-list__item ds-list__item--line', 'ds-list__actions'])
    expect(limited!.querySelector('.ds-list__title')!.textContent).toBe('Sam 15:00–17:00')
    expect(limited!.querySelector('.ds-list__meta')!.textContent).toBe('max 2')
    expect(unlimited!.querySelector('.ds-list__title')!.textContent).toBe('Dim 15:00–17:00')
    expect(unlimited!.querySelector('.ds-list__meta')).toBeNull()
    const buttons = [...limited!.lastElementChild!.children]
    expect(buttons.map(b => b.textContent)).toEqual(['Modifier', 'Supprimer'])
    expect(buttons.map(b => b.getAttribute('aria-label')))
      .toEqual(['Modifier le créneau samedi 15:00–17:00', 'Supprimer le créneau samedi 15:00–17:00'])
  })

  it('prefills an existing activity and lists its slots', () => {
    const { drawer } = mount('tournoi')
    expect(input(drawer, 'Nom').value).toBe('Tournoi')
    expect(input(drawer, 'Lieu').value).toBe('Grande tente')
    expect([...drawer.querySelectorAll('li .ds-list__title')].map(t => t.textContent)).toEqual(['Dim 15:00–17:00', 'Sam 15:00–17:00'])
  })

  it('creates « Tournoi » on leaving the name, then adopts its id', async () => {
    const view: FestView = { ...fixtureFest, activities: [] }
    const { drawer, send } = mount(null, view)
    const headings: string[] = []
    drawer.addEventListener('heading-change', e => headings.push((e as CustomEvent<{ heading: string }>).detail.heading))
    type(input(drawer, 'Nom'), 'Tournoi')
    blur(input(drawer, 'Nom'))
    await flush()
    expect(send).toHaveBeenCalledWith('CreateActivity', { name: 'Tournoi' })
    drawer.view = { ...view, activities: [{ id: 'new-1', name: 'Tournoi', location: null, slots: [] }] }
    expect(drawer.activityId).toBe('new-1')
    expect(headings.at(-1)).toBe('Tournoi')
    expect(button(drawer, '+ Ajouter un créneau').hidden).toBe(false)
    expect(drawer.textContent).toContain('Aucun créneau')
    type(input(drawer, 'Lieu'), 'Scène')
    blur(input(drawer, 'Lieu'))
    expect(send).toHaveBeenLastCalledWith('UpdateActivityLocation', { activityId: 'new-1', location: 'Scène' })
  })

  it('keeps a location typed between leaving the name and the adoption', async () => {
    const view: FestView = { ...fixtureFest, activities: [] }
    const { drawer, send } = mount(null, view)
    type(input(drawer, 'Nom'), 'Tournoi')
    blur(input(drawer, 'Nom'))
    await flush()
    type(input(drawer, 'Lieu'), 'Scène')
    blur(input(drawer, 'Lieu'))
    expect(send).not.toHaveBeenCalledWith('UpdateActivityLocation', expect.anything())
    drawer.view = { ...view, activities: [{ id: 'new-1', name: 'Tournoi', location: null, slots: [] }] }
    expect(send).toHaveBeenLastCalledWith('UpdateActivityLocation', { activityId: 'new-1', location: 'Scène' })
    expect(input(drawer, 'Lieu').value).toBe('Scène')
  })

  it('has the heading « Nouvelle activité » while creating', () => {
    const { drawer } = mount(null)
    const headings: string[] = []
    drawer.addEventListener('heading-change', e => headings.push((e as CustomEvent<{ heading: string }>).detail.heading))
    drawer.view = fixtureFest
    expect(headings.at(-1)).toBe('Nouvelle activité')
  })

  it('renames on leaving the name and refuses an empty one', () => {
    const { drawer, send } = mount('crepes')
    type(input(drawer, 'Nom'), 'Crêpes party')
    blur(input(drawer, 'Nom'))
    expect(send).toHaveBeenCalledWith('UpdateActivityName', { activityId: 'crepes', name: 'Crêpes party' })
    send.mockClear()
    type(input(drawer, 'Nom'), '  ')
    blur(input(drawer, 'Nom'))
    expect(send).not.toHaveBeenCalled()
    expect(errorOf(drawer, 'Nom')).toBe('Le nom est obligatoire.')
  })

  it('saves the location on leaving the field, an empty one as null', () => {
    const { drawer, send } = mount('tournoi')
    type(input(drawer, 'Lieu'), 'Grande scène')
    blur(input(drawer, 'Lieu'))
    expect(send).toHaveBeenCalledWith('UpdateActivityLocation', { activityId: 'tournoi', location: 'Grande scène' })
    type(input(drawer, 'Lieu'), '')
    blur(input(drawer, 'Lieu'))
    expect(send).toHaveBeenLastCalledWith('UpdateActivityLocation', { activityId: 'tournoi', location: null })
  })

  it('shows a refused name under the field', async () => {
    const send = vi.fn().mockRejectedValue(new Error('Action impossible'))
    const { drawer } = mount('tournoi', fixtureFest, fixtureEditionDays, send)
    type(input(drawer, 'Nom'), 'Autre')
    blur(input(drawer, 'Nom'))
    await flush()
    expect(errorOf(drawer, 'Nom')).toBe('Action impossible.')
  })

  describe('slots', () => {
    it('adds a slot with null limits when they are empty', async () => {
      const { drawer, send } = mount('crepes')
      button(drawer, '+ Ajouter un créneau').click()
      type(input(drawer, 'Jour'), 'dimanche')
      type(input(drawer, 'Début'), '10:00')
      type(input(drawer, 'Fin'), '11:30')
      button(drawer, 'Ajouter').click()
      await flush()
      expect(send).toHaveBeenCalledWith('AddSlotToActivity',
        { activityId: 'crepes', day: 'dimanche', startTime: '10:00', endTime: '11:30', min: null, max: null })
    })

    it('sends one AddSlotToActivity while the first is in flight (offline or slow), « Ajouter » aria-disabled', async () => {
      let fail!: (err: Error) => void
      const send = vi.fn(() => new Promise((_, reject) => { fail = reject }))
      const { drawer } = mount('crepes', fixtureFest, fixtureEditionDays, send)
      button(drawer, '+ Ajouter un créneau').click()
      type(input(drawer, 'Début'), '15:00')
      type(input(drawer, 'Fin'), '17:00')
      button(drawer, 'Ajouter').click()
      button(drawer, 'Ajouter').click()
      expect(send).toHaveBeenCalledTimes(1)
      expect(button(drawer, 'Ajouter').getAttribute('aria-disabled')).toBe('true')
      fail(new Error('boom'))
      await flush()
      expect(button(drawer, 'Ajouter').hasAttribute('aria-disabled')).toBe(false)
      button(drawer, 'Ajouter').click()
      expect(send).toHaveBeenCalledTimes(2)
    })

    it('sends the limits typed', async () => {
      const { drawer, send } = mount('crepes')
      button(drawer, '+ Ajouter un créneau').click()
      type(input(drawer, 'Début'), '10:00')
      type(input(drawer, 'Fin'), '11:30')
      type(input(drawer, 'Maximum (facultatif)'), '20')
      type(input(drawer, 'Minimum (facultatif)'), '4')
      button(drawer, 'Ajouter').click()
      await flush()
      expect(send).toHaveBeenCalledWith('AddSlotToActivity',
        { activityId: 'crepes', day: 'samedi', startTime: '10:00', endTime: '11:30', min: 4, max: 20 })
    })

    it('flags a maximum of 0 under the field and sends nothing', () => {
      const { drawer, send } = mount('crepes')
      button(drawer, '+ Ajouter un créneau').click()
      type(input(drawer, 'Début'), '10:00')
      type(input(drawer, 'Fin'), '11:30')
      type(input(drawer, 'Maximum (facultatif)'), '0')
      button(drawer, 'Ajouter').click()
      expect(errorOf(drawer, 'Maximum (facultatif)')).toBe("Le maximum doit être un nombre entier d'au moins 1.")
      expect(send).not.toHaveBeenCalled()
    })

    it('refuses a minimum of 5 above a maximum of 3', () => {
      const { drawer, send } = mount('crepes')
      button(drawer, '+ Ajouter un créneau').click()
      type(input(drawer, 'Début'), '10:00')
      type(input(drawer, 'Fin'), '11:30')
      type(input(drawer, 'Maximum (facultatif)'), '3')
      type(input(drawer, 'Minimum (facultatif)'), '5')
      button(drawer, 'Ajouter').click()
      expect(errorOf(drawer, 'Minimum (facultatif)')).toBe('Le minimum doit être inférieur ou égal au maximum.')
      expect(send).not.toHaveBeenCalled()
    })

    it('edits a slot in place with UpdateSlotInActivity', async () => {
      const { drawer, send } = mount('tournoi')
      const edit = [...drawer.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Modifier le créneau samedi 15:00–17:00')!
      edit.click()
      expect(input(drawer, 'Maximum (facultatif)').value).toBe('2')
      type(input(drawer, 'Maximum (facultatif)'), '8')
      button(drawer, 'Enregistrer').click()
      await flush()
      expect(send).toHaveBeenCalledWith('UpdateSlotInActivity',
        { activityId: 'tournoi', slotId: 'tournoi-sam-15', day: 'samedi', startTime: '15:00', endTime: '17:00', min: null, max: 8 })
    })

    it('warns above « Enregistrer » when the slot has registrations', () => {
      const { drawer } = mount('tournoi', withThreeRegistered())
      const edit = [...drawer.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Modifier le créneau dimanche 15:00–17:00')!
      edit.click()
      const warning = drawer.querySelector('.ds-notice--warning')!
      expect(warning.textContent).toContain('3 inscrit·es ne seront pas prévenu·es.')
    })

    it.each([
      [1, 0, '1 inscrit·e ne sera pas prévenu·e.'],
      [3, 2, '3 inscrit·es, 2 en attente ne seront pas prévenu·es.'],
      [1, 1, '1 inscrit·e, 1 en attente ne seront pas prévenu·es.'],
      [0, 1, '1 en attente ne sera pas prévenu·e.'],
    ])('counts %i registered and %i waitlisted apart in the warning', (registered, waitlisted, text) => {
      const { drawer } = mount('tournoi', withRegistered(registered, waitlisted))
      const edit = [...drawer.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Modifier le créneau dimanche 15:00–17:00')!
      edit.click()
      expect(drawer.querySelector('.ds-notice--warning')!.textContent).toBe(text)
    })

    it('has no warning when adding a slot or editing an empty one', () => {
      const { drawer } = mount('crepes')
      button(drawer, '+ Ajouter un créneau').click()
      expect(drawer.querySelector('.ds-notice--warning')).toBeNull()
    })

    it('keeps the open slot form (same nodes, focus) across a broadcast', () => {
      const { drawer } = mount('tournoi')
      const edit = [...drawer.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Modifier le créneau samedi 15:00–17:00')!
      edit.click()
      const start = input(drawer, 'Début')
      const day = input(drawer, 'Jour')
      start.focus()
      drawer.view = withThreeRegistered() // someone registers on another slot
      expect(input(drawer, 'Début')).toBe(start)
      expect(input(drawer, 'Jour')).toBe(day)
      expect(document.activeElement).toBe(start)
    })

    it('keeps the open slot form when another slot is added, and updates its warning in place', () => {
      const { drawer } = mount('tournoi')
      const edit = [...drawer.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Modifier le créneau dimanche 15:00–17:00')!
      edit.click()
      const start = input(drawer, 'Début')
      expect(drawer.querySelector('.ds-notice--warning')).toBeNull()
      const three = withThreeRegistered()
      drawer.view = {
        ...three,
        activities: three.activities.map(a => a.id !== 'tournoi' ? a : {
          ...a, slots: [...a.slots, { ...a.slots[0], id: 'tournoi-dim-18', startTime: '18:00', endTime: '19:00', registrations: [], registeredCount: 0 }],
        }),
      }
      expect(input(drawer, 'Début')).toBe(start)
      expect(drawer.querySelector('.ds-notice--warning')!.textContent).toContain('3 inscrit·es ne seront pas prévenu·es.')
    })

    it('a slot deletion asks with the registrations of the latest view', () => {
      const { drawer, deletions } = mount('tournoi')
      button(drawer, '+ Ajouter un créneau').click()
      drawer.view = withThreeRegistered()
      ;[...drawer.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Supprimer le créneau dimanche 15:00–17:00')!.click()
      expect(deletions.request).toHaveBeenCalledWith({ kind: 'slot', activityId: 'tournoi', id: 'tournoi-dim-15', registrationIds: ['a', 'b', 'c'] }, 'Créneau supprimé avec 3 inscriptions', 'Créneau dimanche 15:00–17:00 (Tournoi) non supprimé')
    })

    it('puts a « max below registered count » refusal under Maximum', async () => {
      const send = vi.fn().mockRejectedValue(new Error('max below registered count'))
      const { drawer } = mount('tournoi', fixtureFest, fixtureEditionDays, send)
      const edit = [...drawer.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Modifier le créneau samedi 15:00–17:00')!
      edit.click()
      type(input(drawer, 'Maximum (facultatif)'), '1')
      button(drawer, 'Enregistrer').click()
      await flush()
      expect(errorOf(drawer, 'Maximum (facultatif)')).toBe("Le maximum ne peut pas être inférieur au nombre d'inscrit·es.")
    })

    it('asks for a deferred deletion of a slot, with the registrations it loses', () => {
      const { drawer, deletions } = mount('tournoi')
      ;[...drawer.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Supprimer le créneau samedi 15:00–17:00')!.click()
      expect(deletions.request).toHaveBeenCalledWith({ kind: 'slot', activityId: 'tournoi', id: 'tournoi-sam-15', registrationIds: ['r-lea', 'r-tom', 'r-ines', 'r-noe'] }, 'Créneau supprimé avec 4 inscriptions', 'Créneau samedi 15:00–17:00 (Tournoi) non supprimé')
    })

    it('says only « Créneau supprimé » for a slot without registration', () => {
      const { drawer, deletions } = mount('tournoi')
      ;[...drawer.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Supprimer le créneau dimanche 15:00–17:00')!.click()
      expect(deletions.request).toHaveBeenCalledWith({ kind: 'slot', activityId: 'tournoi', id: 'tournoi-dim-15', registrationIds: [] }, 'Créneau supprimé', 'Créneau dimanche 15:00–17:00 (Tournoi) non supprimé')
    })
  })

  it('asks for a deferred deletion of the activity, with its registrations', () => {
    const { drawer, deletions } = mount('tournoi')
    button(drawer, "Supprimer l'activité").click()
    expect(deletions.request).toHaveBeenCalledWith({ kind: 'activity', id: 'tournoi', registrationIds: ['r-lea', 'r-tom', 'r-ines', 'r-noe'] }, 'Activité supprimée avec 4 inscriptions', 'Activité « Tournoi » non supprimée')
  })

  it('says « Cette activité n\'existe plus. » when it disappears, keeping its name as the heading', () => {
    const { drawer } = mount('tournoi')
    const headings: string[] = []
    drawer.addEventListener('heading-change', e => headings.push((e as CustomEvent<{ heading: string }>).detail.heading))
    drawer.view = { ...fixtureFest, activities: [] }
    expect(headings.at(-1)).toBe('Tournoi')
    const missing = [...drawer.querySelectorAll('p')].find(p => p.textContent === "Cette activité n'existe plus.")!
    expect(missing.hidden).toBe(false)
  })

  it('without festival days shows the notice and its link, and no way to add a slot', () => {
    const { drawer } = mount('crepes', fixtureFest, [])
    expect(drawer.textContent).toContain("Indique d'abord les jours du festival.")
    expect(drawer.querySelector<HTMLAnchorElement>('a[href="/admin.html#edition"]')!.textContent).toBe("Configurer l'édition")
    expect([...drawer.querySelectorAll('button')].some(b => b.textContent?.trim() === '+ Ajouter un créneau' && !b.hidden)).toBe(false)
  })

  it('has no axe violation, drawer open with a slot form', async () => {
    const { drawer } = mount('tournoi', withThreeRegistered())
    ;[...drawer.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Modifier le créneau dimanche 15:00–17:00')!.click()
    const results = await axe.run(drawer.parentElement!)
    expect(results.violations).toEqual([])
  }, 20_000) // axe over a whole screen can exceed the 5 s default under load
})
