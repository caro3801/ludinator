import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './AssignDrawer'
import type { AssignDrawer } from './AssignDrawer'
import { HEADING_CHANGE } from './PostDrawer'
import { fixtureA } from '../../../application/planning/fixtureA'
import type { CrewView } from '../../../application/planning/CrewView'
import type { ToastOptions } from '../../../../design-system/components/DsToaster'

const SLOT = 'bar-sam-18'
const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))

const withAssignments = (...extra: Array<[string, string]>): CrewView => ({
  ...fixtureA,
  schedule: {
    ...fixtureA.schedule!,
    assignments: [
      ...fixtureA.schedule!.assignments,
      ...extra.map(([volunteerId, slotId], i) => ({ id: `x${i}`, volunteerId, slotId })),
    ],
  },
})

function mount(view: CrewView = fixtureA, send = vi.fn().mockResolvedValue({})) {
  const drawer = document.createElement('assign-drawer') as AssignDrawer
  drawer.send = send
  const toast = vi.fn()
  drawer.toast = toast
  drawer.slotId = SLOT
  drawer.view = view
  const main = document.createElement('main')
  main.append(drawer)
  document.body.append(main)
  return { drawer, send, toast }
}

const lastToast = (toast: ReturnType<typeof vi.fn>) => toast.mock.calls.at(-1)![0] as ToastOptions

function button(root: ParentNode, label: string): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].find(b => b.textContent?.trim() === label || b.getAttribute('aria-label') === label)
  if (!found) throw new Error(`no button « ${label} »`)
  return found
}

const titles = (root: ParentNode) => [...root.querySelectorAll('.ds-list__title')].map(t => t.textContent)

afterEach(() => document.body.replaceChildren())

describe('AssignDrawer', () => {
  it('is a column of named sections', () => {
    const { drawer } = mount()
    expect(drawer.classList.contains('ds-sections')).toBe(true)
    const [there, available, unavailable] = [...drawer.children]
    expect(drawer.children).toHaveLength(3)
    expect(there!.classList.contains('ds-stack')).toBe(true)
    expect(there!.textContent).toContain('déjà là : Léa')
    expect(there!.contains(button(drawer, 'Retirer Léa'))).toBe(true)
    expect([...drawer.querySelectorAll('section.ds-section')]).toEqual([available])
    const title = available!.querySelector(`#${available!.getAttribute('aria-labelledby')}`)!
    expect([title.tagName, title.textContent]).toEqual(['H3', 'Disponibles (3)'])
    // The search sits between the title and the list it filters.
    expect(title.nextElementSibling!.querySelector('input[type="search"]')).not.toBeNull()
    expect(title.nextElementSibling!.nextElementSibling).toBe(drawer.querySelector('[data-group="available"]'))
    expect(unavailable!.matches('details.ds-disclosure')).toBe(true)
    expect(unavailable!.querySelector('summary')!.textContent).toContain('Indisponibles (')
  })

  it('puts the two answers of a forced assignment side by side under the question', () => {
    const { drawer } = mount()
    button(drawer, 'Affecter Paul quand même').click()
    const actions = button(drawer, 'Annuler').parentElement!
    expect(actions.classList.contains('ds-actions')).toBe(true)
    expect(actions.parentElement!.classList.contains('ds-stack')).toBe(true)
  })

  it('announces its heading and summarises who is there and what is missing', () => {
    const heading = vi.fn()
    const { drawer } = mount()
    drawer.addEventListener(HEADING_CHANGE, e => heading((e as CustomEvent).detail.heading))
    drawer.view = fixtureA
    expect(heading).toHaveBeenCalledWith('Affecter · Bar 18:00–20:00')
    expect(drawer.textContent).toContain('Samedi · déjà là : Léa · il manque 2')
  })

  it('says il manque 3 when nobody is there, and complet at the minimum', () => {
    const { drawer } = mount({ ...fixtureA, schedule: { ...fixtureA.schedule!, assignments: [] } })
    expect(drawer.textContent).toContain('Samedi · il manque 3')
    drawer.view = withAssignments(['tom', SLOT], ['ines', SLOT])
    expect(drawer.textContent).toContain('Samedi · déjà là : Léa, Tom, Inès · complet')
  })

  it('marks no row as opening something: touching a name assigns the person', () => {
    const { drawer } = mount()
    expect(drawer.querySelector('button.ds-list__item')).not.toBeNull()
    expect(drawer.querySelector('.ds-list__item--open')).toBeNull()
  })

  it('lists the available people by hours with their hours as meta', () => {
    const { drawer } = mount()
    expect(drawer.textContent).toContain('Disponibles (3)')
    const available = drawer.querySelector('[data-group="available"]')!
    expect(titles(available)).toEqual(['Tom', 'Inès', 'Karim'])
    expect([...available.querySelectorAll('.ds-list__meta')].map(m => m.textContent)).toEqual(['2 h', '4 h', '6 h 30'])
  })

  it('sends AssignVolunteer and toasts « affecté·e » with Annuler', async () => {
    const { drawer, send, toast } = mount()
    button(drawer, 'Affecter Tom').click()
    expect(send).toHaveBeenCalledWith('AssignVolunteer', { volunteerId: 'tom', slotId: SLOT })
    await flush()
    expect(lastToast(toast).message).toBe('Tom affecté·e')
    expect(lastToast(toast).actionLabel).toBe('Annuler')
  })

  it('Annuler unassigns the assignment found in the latest view', async () => {
    const { drawer, send, toast } = mount()
    button(drawer, 'Affecter Tom').click()
    await flush()
    drawer.view = withAssignments(['tom', SLOT])
    lastToast(toast).onAction!()
    expect(send).toHaveBeenLastCalledWith('UnassignVolunteer', { assignmentId: 'x0' })
  })

  it('Annuler before the view arrives unassigns as soon as the assignment shows up', async () => {
    const { drawer, send, toast } = mount()
    button(drawer, 'Affecter Tom').click()
    await flush()
    lastToast(toast).onAction!()
    expect(send).toHaveBeenCalledTimes(1)
    drawer.view = withAssignments(['tom', SLOT])
    expect(send).toHaveBeenLastCalledWith('UnassignVolunteer', { assignmentId: 'x0' })
    drawer.view = withAssignments(['tom', SLOT])
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('drops a pending Annuler when the next view does not hold the assignment (no late unassign)', async () => {
    const { drawer, send, toast } = mount()
    button(drawer, 'Affecter Tom').click()
    await flush()
    lastToast(toast).onAction!()
    drawer.view = fixtureA // someone removed it meanwhile
    drawer.view = withAssignments(['tom', SLOT]) // assigned again later, on purpose
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('puts Paul in the collapsed Indisponibles group with his hours', () => {
    const { drawer } = mount()
    const details = drawer.querySelector('details.ds-disclosure') as HTMLDetailsElement
    expect(details.open).toBe(false)
    expect(details.querySelector('summary')!.textContent).toContain('Indisponibles (2)')
    expect(details.textContent).toContain('Paul')
    expect(details.textContent).toContain('14:00–17:00 seulement')
  })

  it('keeps the disclosure open or closed across view updates', () => {
    const { drawer } = mount()
    const details = () => drawer.querySelector('details') as HTMLDetailsElement
    details().open = true
    drawer.view = withAssignments(['tom', SLOT])
    expect(details().open).toBe(true)
  })

  it('forces an assignment after an in-place confirmation', async () => {
    const { drawer, send, toast } = mount()
    button(drawer, 'Affecter Paul quand même').click()
    expect(send).not.toHaveBeenCalled()
    expect(drawer.textContent).toContain('Paul : 14:00–17:00 seulement. Affecter quand même ?')
    expect(document.activeElement?.textContent).toContain('Paul : 14:00–17:00 seulement. Affecter quand même ?')
    button(drawer, 'Confirmer').click()
    expect(send).toHaveBeenCalledWith('AssignVolunteer', { volunteerId: 'paul', slotId: SLOT })
    await flush()
    expect(lastToast(toast).message).toBe('Paul affecté·e')
  })

  it('Annuler closes the confirmation and returns focus to « Affecter Paul quand même »', () => {
    const { drawer, send } = mount()
    button(drawer, 'Affecter Paul quand même').click()
    button(drawer, 'Annuler').click()
    expect(drawer.textContent).not.toContain('Affecter quand même ?')
    expect(document.activeElement).toBe(button(drawer, 'Affecter Paul quand même'))
    expect(send).not.toHaveBeenCalled()
  })

  it('shows Max as disabled with the reason, and sends nothing when clicked', () => {
    const { drawer, send } = mount()
    const row = [...drawer.querySelectorAll<HTMLElement>('[aria-disabled="true"]')].find(r => r.textContent?.includes('Max'))!
    expect(row.textContent).toContain('occupé·e : Accueil 18:00–22:00')
    expect(row.closest('button')).toBeNull()
    row.click()
    expect(send).not.toHaveBeenCalled()
  })

  it('emits complete only on the incomplete to complete transition', () => {
    const { drawer } = mount()
    const complete = vi.fn()
    drawer.addEventListener('assign-complete', complete)
    drawer.view = withAssignments(['tom', SLOT])
    expect(complete).not.toHaveBeenCalled()
    drawer.view = withAssignments(['tom', SLOT], ['ines', SLOT])
    expect(complete).toHaveBeenCalledTimes(1)
    drawer.view = withAssignments(['tom', SLOT], ['ines', SLOT], ['karim', SLOT])
    expect(complete).toHaveBeenCalledTimes(1)
  })

  it('does not emit complete when opened on an already complete slot', () => {
    const complete = vi.fn()
    const drawer = document.createElement('assign-drawer') as AssignDrawer
    drawer.addEventListener('assign-complete', complete)
    drawer.toast = vi.fn()
    drawer.slotId = SLOT
    drawer.view = withAssignments(['tom', SLOT], ['ines', SLOT])
    document.body.append(drawer)
    drawer.view = withAssignments(['tom', SLOT], ['ines', SLOT])
    expect(complete).not.toHaveBeenCalled()
  })

  it('filters the three groups by name and keeps the search input and its focus', () => {
    const { drawer } = mount()
    const search = [...drawer.querySelectorAll('label')].find(l => l.textContent === 'Rechercher un bénévole')!
    const input = drawer.querySelector<HTMLInputElement>(`#${(search as HTMLLabelElement).htmlFor}`)!
    input.focus()
    input.value = 'in'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    expect(titles(drawer.querySelector('[data-group="available"]')!)).toEqual(['Inès'])
    expect(drawer.textContent).toContain('Disponibles (1)')
    expect(drawer.textContent).toContain('Indisponibles (0)')
    expect(drawer.querySelector(`#${(search as HTMLLabelElement).htmlFor}`)).toBe(input)
    expect(document.activeElement).toBe(input)
  })

  describe('nobody under « Disponibles »', () => {
    const NOBODY = 'Personne de disponible.'
    const NO_MATCH = 'Personne ne correspond à la recherche.'
    const section = (drawer: AssignDrawer) => drawer.querySelector('section.ds-section')!
    const field = (drawer: AssignDrawer) => drawer.querySelector<HTMLInputElement>('input[type="search"]')!
    const search = (drawer: AssignDrawer, text: string) => {
      field(drawer).value = text
      field(drawer).dispatchEvent(new Event('input', { bubbles: true }))
    }

    it('says the search matches nobody, and clears it: the focus goes back to the search', () => {
      const { drawer } = mount()
      search(drawer, 'zzz')
      expect(section(drawer).textContent).toContain(NO_MATCH)
      expect(section(drawer).textContent).not.toContain(NOBODY)
      expect(drawer.querySelector<HTMLElement>('[data-group="available"]')!.hidden).toBe(true)
      const clear = button(drawer, 'Effacer la recherche')
      clear.focus()
      clear.click()
      expect(field(drawer).value).toBe('')
      expect(document.activeElement).toBe(field(drawer))
      expect(section(drawer).textContent).not.toContain(NO_MATCH)
      expect(drawer.querySelector<HTMLElement>('[data-group="available"]')!.hidden).toBe(false)
      expect(titles(drawer.querySelector('[data-group="available"]')!)).toEqual(['Tom', 'Inès', 'Karim'])
    })

    it.each([
      ['unavailable', 'paul', fixtureA],
      ['already on the slot', 'tom', withAssignments(['tom', SLOT])],
    ])('does not say that nobody matches when the search finds someone %s', (_, text, view) => {
      const { drawer } = mount(view)
      search(drawer, text)
      expect(section(drawer).textContent).toContain('Personne de disponible ne correspond à la recherche.')
      expect(section(drawer).textContent).not.toContain(NO_MATCH)
      button(drawer, 'Effacer la recherche').click()
      expect(field(drawer).value).toBe('')
    })

    it('keeps « Personne de disponible. » when nobody is, whatever the search', () => {
      const { drawer } = mount(withAssignments(['tom', SLOT], ['ines', SLOT], ['karim', SLOT]))
      for (const text of ['', 'zzz']) {
        search(drawer, text)
        expect(section(drawer).textContent).toContain(NOBODY)
        expect(section(drawer).textContent).not.toContain(NO_MATCH)
        expect(section(drawer).querySelector('button')).toBeNull()
      }
    })

    it('keeps the focus on the clear button when a new state arrives', () => {
      const { drawer } = mount()
      search(drawer, 'zzz')
      button(drawer, 'Effacer la recherche').focus()
      drawer.view = { ...fixtureA }
      expect(document.activeElement).toBe(button(drawer, 'Effacer la recherche'))
    })

    it('has no axe violation', async () => {
      const { drawer } = mount()
      search(drawer, 'zzz')
      const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
      expect(res.violations).toEqual([])
    })
  })

  describe('focus after an assignment never falls back to the search input', () => {
    it('goes to the first row of the same group', () => {
      const { drawer } = mount()
      button(drawer, 'Affecter Tom').focus()
      drawer.view = withAssignments(['tom', SLOT])
      expect(document.activeElement).toBe(button(drawer, 'Affecter Inès'))
    })

    it('goes to the « Disponibles » heading when the group is empty', () => {
      const { drawer } = mount(withAssignments(['tom', SLOT], ['ines', SLOT]))
      button(drawer, 'Affecter Karim').focus()
      drawer.view = withAssignments(['tom', SLOT], ['ines', SLOT], ['karim', SLOT])
      const heading = drawer.querySelector('h3')!
      expect(heading.textContent).toBe('Disponibles (0)')
      expect(heading.tabIndex).toBe(-1)
      expect(document.activeElement).toBe(heading)
    })

    it('after a forced assignment, goes to the « Disponibles » heading when no forcible row is left', () => {
      const { drawer } = mount()
      drawer.querySelector('details')!.open = true
      button(drawer, 'Affecter Paul quand même').click()
      button(drawer, 'Confirmer').focus()
      drawer.view = withAssignments(['paul', SLOT])
      expect(document.activeElement).toBe(drawer.querySelector('h3'))
    })
  })

  it('resets the search and the disclosure when the slot changes', () => {
    const { drawer } = mount()
    const label = [...drawer.querySelectorAll('label')].find(l => l.textContent === 'Rechercher un bénévole') as HTMLLabelElement
    const input = drawer.querySelector<HTMLInputElement>(`#${label.htmlFor}`)!
    input.value = 'in'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    ;(drawer.querySelector('details') as HTMLDetailsElement).open = true
    drawer.slotId = 'bar-dim-14'
    expect(input.value).toBe('')
    expect((drawer.querySelector('details') as HTMLDetailsElement).open).toBe(false)
    expect(drawer.querySelector('[data-group="available"]')!.querySelectorAll('button')).toHaveLength(6)
  })

  it('Retirer sends UnassignVolunteer then toasts with an Annuler that reassigns', async () => {
    const { drawer, send, toast } = mount()
    button(drawer, 'Retirer Léa').click()
    expect(send).toHaveBeenCalledWith('UnassignVolunteer', { assignmentId: 'a1' })
    await flush()
    expect(lastToast(toast).message).toBe('Léa retiré·e')
    lastToast(toast).onAction!()
    expect(send).toHaveBeenLastCalledWith('AssignVolunteer', { volunteerId: 'lea', slotId: SLOT })
  })

  it('turns a ConflictError into a readable toast naming the volunteer', async () => {
    const send = vi.fn().mockRejectedValue(new Error('Volunteer tom already has a slot overlapping samedi 18:00-20:00'))
    const { drawer, toast } = mount(fixtureA, send)
    button(drawer, 'Affecter Tom').click()
    await flush()
    expect(toast).toHaveBeenCalledWith({ message: 'Tom est déjà pris sur un créneau qui chevauche.', waitForAction: true })
  })

  it('toasts other refusals but never forbidden', async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error('already assigned')).mockRejectedValueOnce(new Error('forbidden'))
    const { drawer, toast } = mount(fixtureA, send)
    button(drawer, 'Affecter Tom').click()
    await flush()
    expect(toast).toHaveBeenCalledWith({ message: 'Déjà affecté·e à ce créneau.', waitForAction: true })
    toast.mockClear()
    button(drawer, 'Affecter Tom').click()
    await flush()
    expect(toast).not.toHaveBeenCalled()
  })

  describe('a11y', () => {
    beforeAll(() => { axe.configure({ rules: [{ id: 'color-contrast', enabled: false }] }) })

    it('has no axe violation, no style attribute, no Bootstrap class', async () => {
      const { drawer } = mount()
      button(drawer, 'Affecter Paul quand même').click()
      const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
      expect(res.violations).toEqual([])
      expect(drawer.querySelectorAll('[style]')).toHaveLength(0)
      for (const cls of ['btn', 'card', 'list-group', 'form-control']) expect(drawer.querySelector(`.${cls}`)).toBeNull()
    })
  })
})
