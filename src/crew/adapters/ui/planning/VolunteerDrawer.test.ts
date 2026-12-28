import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './VolunteerDrawer'
import type { VolunteerDrawer } from './VolunteerDrawer'
import { fixtureA } from '../../../application/planning/fixtureA'
import type { CrewView } from '../../../application/planning/CrewView'

const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))

function mount(volunteerId: string, view: CrewView = fixtureA, send = vi.fn().mockResolvedValue({})) {
  const drawer = document.createElement('volunteer-drawer') as VolunteerDrawer
  drawer.send = send
  const toast = vi.fn()
  drawer.toast = toast
  const deletions = { request: vi.fn() }
  drawer.deletions = deletions
  drawer.view = view
  drawer.volunteerId = volunteerId
  const main = document.createElement('main')
  main.append(drawer)
  document.body.append(main)
  return { drawer, send, toast, deletions }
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

function setTime(el: HTMLInputElement, value: string) {
  el.value = value
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}

afterEach(() => document.body.replaceChildren())

describe('VolunteerDrawer', () => {
  it('is a column of named sections', () => {
    const { drawer } = mount('paul')
    const content = drawer.lastElementChild!
    expect(content.classList.contains('ds-sections')).toBe(true)
    const [name, account, presence, slots, remove] = [...content.children]
    expect(content.children).toHaveLength(5)
    expect(name!.contains(input(drawer, 'Nom'))).toBe(true)
    const sections = [...drawer.querySelectorAll('section.ds-section')]
    expect(sections).toEqual([account, presence, slots])
    const titles = sections.map(s => s.querySelector(`#${s.getAttribute('aria-labelledby')}`)!)
    expect(titles.map(t => [t.tagName, t.textContent])).toEqual([['H3', 'Compte'], ['H3', 'Présence'], ['H3', 'Créneaux']])
    expect(account!.textContent).toContain('Aucun compte')
    expect(presence!.querySelector('presence-editor')).not.toBeNull()
    expect(slots!.querySelector('[data-list="slots"]')).not.toBeNull()
    expect(slots!.textContent).toContain('Total : ')
    expect(remove!.contains(button(drawer, 'Supprimer le bénévole'))).toBe(true)
  })

  it('announces the volunteer name as heading and prefills the name', () => {
    const { drawer } = mount('karim')
    const heard = vi.fn()
    drawer.addEventListener('heading-change', e => heard((e as CustomEvent).detail))
    drawer.view = fixtureA
    expect(heard).toHaveBeenCalledWith({ heading: 'Karim' })
    expect(input(drawer, 'Nom').value).toBe('Karim')
  })

  it('limits the name to 100 characters', () => {
    const { drawer } = mount('karim')
    expect(input(drawer, 'Nom').getAttribute('maxlength')).toBe('100')
  })

  it('sends UpdateVolunteerName on blur when changed, nothing when unchanged', () => {
    const { drawer, send } = mount('karim')
    const nom = input(drawer, 'Nom')
    nom.dispatchEvent(new Event('blur'))
    expect(send).not.toHaveBeenCalled()
    nom.value = ' Karima '
    nom.dispatchEvent(new Event('blur'))
    expect(send).toHaveBeenCalledWith('UpdateVolunteerName', { volunteerId: 'karim', name: 'Karima' })
  })

  it('shows the refusal in the name field error', async () => {
    const { drawer } = mount('karim', fixtureA, vi.fn().mockRejectedValue(new Error('Un bénévole avec le nom "X" existe déjà.')))
    const nom = input(drawer, 'Nom')
    nom.value = 'Tom'
    nom.dispatchEvent(new Event('blur'))
    await flush()
    expect(drawer.querySelector('.ds-field__error')!.textContent).toContain('Un bénévole avec le nom "X" existe déjà.')
  })

  it('shows Aucun compte without any link, and Relié au compte when linked', () => {
    const { drawer } = mount('karim')
    expect(drawer.textContent).toContain('Aucun compte')
    expect(drawer.querySelector('a')).toBeNull()
    document.body.replaceChildren()
    const linked = mount('karim', { ...fixtureA, accountLinks: [{ accountId: 'acc', volunteerId: 'karim' }] })
    expect(linked.drawer.textContent).toContain('Relié au compte')
    expect(linked.drawer.textContent).not.toContain('Aucun compte')
    expect(linked.drawer.querySelector('a')).toBeNull()
  })

  it('lists the slots sorted by day then time, with total', () => {
    const { drawer } = mount('karim')
    const items = [...drawer.querySelectorAll('[data-list="slots"] li')].map(li => [
      [...li.querySelectorAll('.ds-list__title.ds-parts > *')].map(p => p.textContent), li.querySelector('button')!.textContent,
    ])
    expect(items).toEqual([[['Vendredi', 'Cuisine', '08:00–10:00'], 'Retirer'], [['Samedi', 'Cuisine', '09:30–14:00'], 'Retirer']])
    expect(drawer.textContent).toContain('6 h 30')
  })

  it('Retirer sends UnassignVolunteer and offers Annuler, which assigns again', async () => {
    const { drawer, send, toast } = mount('karim')
    drawer.querySelector<HTMLButtonElement>('[aria-label="Retirer samedi Cuisine 09:30–14:00"]')!.click()
    expect(send).toHaveBeenCalledWith('UnassignVolunteer', { assignmentId: 'a6' })
    await flush()
    const options = toast.mock.calls.at(-1)![0]
    expect(options.actionLabel).toBe('Annuler')
    options.onAction()
    expect(send).toHaveBeenLastCalledWith('AssignVolunteer', { volunteerId: 'karim', slotId: 'cuisine-sam' })
  })

  it('toasts a refusal of Retirer but not forbidden', async () => {
    const { drawer, toast } = mount('karim', fixtureA, vi.fn().mockRejectedValue(new Error('internal')))
    drawer.querySelector<HTMLButtonElement>('[aria-label^="Retirer vendredi"]')!.click()
    await flush()
    expect(toast).toHaveBeenCalledWith({ message: 'Action impossible.', waitForAction: true })
    toast.mockClear()
    document.body.replaceChildren()
    const f = mount('karim', fixtureA, vi.fn().mockRejectedValue(new Error('forbidden')))
    f.drawer.querySelector<HTMLButtonElement>('[aria-label^="Retirer vendredi"]')!.click()
    await flush()
    expect(f.toast).not.toHaveBeenCalled()
  })

  describe('focus after « Retirer »', () => {
    const without = (...ids: string[]): CrewView => ({
      ...fixtureA,
      schedule: { ...fixtureA.schedule!, assignments: fixtureA.schedule!.assignments.filter(a => !ids.includes(a.id)) },
    })
    const removeOf = (drawer: VolunteerDrawer, id: string) => drawer.querySelector<HTMLButtonElement>(`[data-key="remove:${id}"]`)!

    it('goes to the neighbouring « Retirer », not to Nom', () => {
      const { drawer } = mount('karim')
      removeOf(drawer, 'a5').focus()
      drawer.view = without('a5')
      expect(document.activeElement).toBe(removeOf(drawer, 'a6'))
    })

    it('goes to the previous « Retirer » when the last row is removed', () => {
      const { drawer } = mount('karim')
      removeOf(drawer, 'a6').focus()
      drawer.view = without('a6')
      expect(document.activeElement).toBe(removeOf(drawer, 'a5'))
    })

    it('goes to the « Créneaux » heading when no slot is left', () => {
      const { drawer } = mount('karim', without('a6'))
      removeOf(drawer, 'a5').focus()
      drawer.view = without('a5', 'a6')
      const heading = document.activeElement as HTMLElement
      expect(heading.tagName).toBe('H3')
      expect(heading.textContent).toBe('Créneaux')
      expect(heading.tabIndex).toBe(-1)
    })
  })

  it('says there is no slot for a volunteer without assignment', () => {
    const { drawer } = mount('paul')
    expect(drawer.textContent).toContain('Aucun créneau')
    expect(drawer.textContent).toContain('0 h')
  })

  it('wires the presence editor to SetVolunteerPresence', () => {
    const { drawer, send } = mount('tom')
    const dim = [...drawer.querySelectorAll('ds-segmented')].find(s => s.getAttribute('label') === 'Dimanche')!
    ;[...dim.querySelectorAll('button')].find(b => b.value === 'range')!.click()
    setTime(input(drawer, 'De'), '10:00')
    setTime(input(drawer, 'À'), '18:00')
    expect(send).toHaveBeenCalledWith('SetVolunteerPresence', {
      volunteerId: 'tom', day: 'dimanche', presence: { kind: 'range', from: '10:00', to: '18:00' },
    })
  })

  it('does not send when the range is backwards', () => {
    const { drawer, send } = mount('tom')
    const dim = [...drawer.querySelectorAll('ds-segmented')].find(s => s.getAttribute('label') === 'Dimanche')!
    ;[...dim.querySelectorAll('button')].find(b => b.value === 'range')!.click()
    setTime(input(drawer, 'De'), '18:00')
    setTime(input(drawer, 'À'), '10:00')
    expect(send).not.toHaveBeenCalled()
    expect(drawer.textContent).toContain("L'heure de fin doit suivre l'heure de début.")
  })

  it('uses the slot days when no edition day is configured, and says so when there is none', () => {
    const noDates = mount('tom', { ...fixtureA, editionDays: [] })
    expect([...noDates.drawer.querySelectorAll('ds-segmented')].map(s => s.getAttribute('label')))
      .toEqual(['Vendredi', 'Samedi', 'Dimanche'])
    document.body.replaceChildren()
    const none = mount('tom', { ...fixtureA, editionDays: [], posts: [], schedule: null })
    expect(none.drawer.querySelectorAll('ds-segmented')).toHaveLength(0)
    expect(none.drawer.textContent).toContain('Aucun jour de festival pour l\'instant.')
  })

  it('Supprimer le bénévole requests a deletion', () => {
    const { drawer, deletions, send } = mount('karim')
    const del = button(drawer, 'Supprimer le bénévole')
    expect(del.classList.contains('ds-button--danger')).toBe(true)
    del.click()
    expect(deletions.request).toHaveBeenCalledWith({ kind: 'volunteer', id: 'karim' }, 'Bénévole supprimé', 'Karim non supprimé·e')
    expect(send).not.toHaveBeenCalled()
  })

  it('does not leak the presence draft or error to the next volunteer', () => {
    const { drawer, send } = mount('tom')
    const dim = () => [...drawer.querySelectorAll('ds-segmented')].find(s => s.getAttribute('label') === 'Dimanche')!
    ;[...dim().querySelectorAll('button')].find(b => b.value === 'range')!.click()
    setTime(input(drawer, 'De'), '18:00')
    setTime(input(drawer, 'À'), '10:00')
    expect(drawer.textContent).toContain("L'heure de fin doit suivre")
    drawer.volunteerId = 'karim'
    expect(drawer.querySelector('input[type="time"]')).toBeNull()
    expect(drawer.textContent).not.toContain("L'heure de fin doit suivre")
    expect(dim().getAttribute('value')).toBe('allDay')
    expect(send).not.toHaveBeenCalled()
  })

  it('clears the name error when switching volunteer', () => {
    const { drawer } = mount('karim')
    const nom = input(drawer, 'Nom')
    nom.value = ''
    nom.dispatchEvent(new Event('blur'))
    expect(drawer.querySelector('.ds-field__error')!.textContent).toContain('obligatoire')
    drawer.volunteerId = 'lea'
    expect(drawer.querySelector('.ds-field__error')!.textContent).toBe('')
    expect(input(drawer, 'Nom').hasAttribute('aria-invalid')).toBe(false)
  })

  it('says the volunteer no longer exists', () => {
    const { drawer } = mount('karim')
    drawer.view = { ...fixtureA, volunteers: fixtureA.volunteers.filter(v => v.id !== 'karim') }
    expect(drawer.textContent).toContain("Ce bénévole n'existe plus.")
  })

  describe('a11y', () => {
    beforeAll(() => { axe.configure({ rules: [{ id: 'color-contrast', enabled: false }] }) })

    it('has no axe violation, no style attribute, no Bootstrap class', async () => {
      const { drawer } = mount('lea')
      const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
      expect(res.violations).toEqual([])
      expect(drawer.querySelectorAll('[style]')).toHaveLength(0)
      for (const cls of ['btn', 'card', 'form-control', 'form-select']) expect(drawer.querySelector(`.${cls}`)).toBeNull()
      for (const f of drawer.querySelectorAll('.ds-field')) expect(f.querySelectorAll('.ds-field__error')).toHaveLength(1)
    })
  })
})
