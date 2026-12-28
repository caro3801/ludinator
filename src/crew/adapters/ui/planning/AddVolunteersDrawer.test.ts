import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './AddVolunteersDrawer'
import type { AddVolunteersDrawer } from './AddVolunteersDrawer'
import { fixtureA } from '../../../application/planning/fixtureA'
import type { CrewView } from '../../../application/planning/CrewView'
import type { ToastOptions } from '../../../../design-system/components/DsToaster'

const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))

function mount(send = vi.fn().mockResolvedValue({}), view: CrewView = fixtureA) {
  const panel = document.createElement('add-volunteers-drawer') as AddVolunteersDrawer
  const toast = vi.fn<(options: ToastOptions) => void>()
  const opened: string[] = []
  panel.send = send
  panel.toast = toast
  panel.addEventListener('view-volunteer', e => opened.push((e as CustomEvent<{ volunteerId: string }>).detail.volunteerId))
  panel.view = view
  const main = document.createElement('main')
  main.append(panel)
  document.body.append(main)
  return { panel, send, toast, opened }
}

/** One `send` per call, settled by hand. */
function manualSend() {
  const calls: { resolve(answer?: unknown): void; reject(message: string): void }[] = []
  const send = vi.fn(() => new Promise<unknown>((resolve, reject) => {
    calls.push({ resolve: (answer = {}) => resolve(answer), reject: message => reject(new Error(message)) })
  }))
  return { send, calls }
}

const sections = (p: ParentNode) => [...p.querySelectorAll<HTMLElement>(':scope > section.ds-section')]
const nameField = (p: ParentNode) => p.querySelector<HTMLInputElement>('input')!
const area = (p: ParentNode) => p.querySelector('textarea')!
const error = (p: ParentNode) => sections(p)[0]!.querySelector('.ds-field__error')!
const offlineStatus = (p: ParentNode) => sections(p)[0]!.querySelector(':scope > [role="status"]')!
const addButton = (p: ParentNode) => [...p.querySelectorAll('button')].find(b => b.textContent === 'Ajouter')!
const submitList = (p: ParentNode) => [...p.querySelectorAll('button')].find(b => b.textContent?.startsWith('Ajouter '))!

function typeIn(control: HTMLInputElement | HTMLTextAreaElement, value: string) {
  control.value = value
  control.dispatchEvent(new Event('input', { bubbles: true }))
}
function add(p: ParentNode, name: string) {
  typeIn(nameField(p), name)
  nameField(p).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
}
const withPeople = (...people: { id: string; name: string }[]): CrewView =>
  ({ ...fixtureA, volunteers: [...fixtureA.volunteers, ...people] })

afterEach(() => document.body.replaceChildren())

describe('AddVolunteersDrawer', () => {
  it('has two sections named by their titles', () => {
    const { panel } = mount()
    expect(panel.classList.contains('ds-sections')).toBe(true)
    expect(sections(panel)).toHaveLength(2)
    expect(panel.children).toHaveLength(2)
    const titles = sections(panel).map(s => panel.querySelector(`#${s.getAttribute('aria-labelledby')}`)!)
    expect(titles.map(t => [t.tagName, t.textContent])).toEqual([['H3', 'Un·e bénévole'], ['H3', 'Coller une liste']])
    expect(sections(panel)[1]!.querySelector('bulk-add-volunteers')).not.toBeNull()
  })

  it('puts « Nom » and « Ajouter » on the same row, the error under it', () => {
    const { panel } = mount()
    const row = sections(panel)[0]!.querySelector('.ds-field > .ds-field__row')!
    expect([...row.children]).toEqual([nameField(panel), addButton(panel)])
    expect(row.nextElementSibling).toBe(error(panel))
    expect(panel.querySelector(`label[for="${nameField(panel).id}"]`)!.textContent).toBe('Nom')
    expect(nameField(panel).getAttribute('maxlength')).toBe('100')
  })

  describe('one person', () => {
    it('Enter then the button send Léa then Tom, clear and keep the focus', () => {
      const { panel, send } = mount()
      nameField(panel).focus()
      add(panel, '  Léa ')
      expect(send).toHaveBeenLastCalledWith('CreateVolunteer', { name: 'Léa' })
      expect(nameField(panel).value).toBe('')
      expect(document.activeElement).toBe(nameField(panel))
      typeIn(nameField(panel), 'Tom')
      addButton(panel).click()
      expect(send).toHaveBeenLastCalledWith('CreateVolunteer', { name: 'Tom' })
      expect(nameField(panel).value).toBe('')
      expect(document.activeElement).toBe(nameField(panel))
    })

    it('says what is missing instead of doing nothing', () => {
      const { panel, send } = mount()
      for (const empty of ['', '   ']) {
        typeIn(nameField(panel), empty)
        addButton(panel).click()
        expect(error(panel).textContent).toBe('Indique un nom.')
        expect(nameField(panel).getAttribute('aria-invalid')).toBe('true')
        expect(document.activeElement).toBe(nameField(panel))
      }
      expect(send).not.toHaveBeenCalled()
      add(panel, 'Léa')
      expect(error(panel).textContent).toBe('')
      expect(nameField(panel).hasAttribute('aria-invalid')).toBe(false)
    })

    it('« Indique un nom. » leaves at the first character that makes a name, not at a space', () => {
      const { panel } = mount()
      addButton(panel).click()
      typeIn(nameField(panel), ' ')
      expect(error(panel).textContent).toBe('Indique un nom.')
      expect(nameField(panel).getAttribute('aria-invalid')).toBe('true')
      typeIn(nameField(panel), ' L')
      expect(error(panel).textContent).toBe('')
      expect(nameField(panel).hasAttribute('aria-invalid')).toBe(false)
    })

    it('« Indique un nom. » is gone when the panel is reopened', () => {
      const { panel } = mount()
      const parent = panel.parentElement!
      addButton(panel).click()
      panel.remove()
      parent.append(panel)
      expect(error(panel).textContent).toBe('')
      expect(nameField(panel).hasAttribute('aria-invalid')).toBe(false)
      addButton(panel).click()
      expect(error(panel).textContent).toBe('Indique un nom.')
    })

    it('a refusal stays, also after reopening, until its name is changed', async () => {
      const refusal = 'Un bénévole avec le nom "Léa" existe déjà.'
      const { panel } = mount(vi.fn().mockRejectedValue(new Error(refusal)))
      const parent = panel.parentElement!
      add(panel, 'Léa')
      await flush()
      panel.remove()
      parent.append(panel)
      typeIn(nameField(panel), 'Léa ') // the same name once trimmed
      expect(error(panel).textContent).toBe(refusal)
      expect(nameField(panel).getAttribute('aria-invalid')).toBe('true')
      typeIn(nameField(panel), 'Léa M')
      expect(nameField(panel).value).toBe('Léa M')
      expect(error(panel).textContent).toBe('')
      expect(nameField(panel).hasAttribute('aria-invalid')).toBe(false)
    })

    it('puts the name back and shows the refusal in the field error', async () => {
      const { panel, toast } = mount(vi.fn().mockRejectedValue(new Error('Un bénévole avec le nom "X" existe déjà.')))
      add(panel, 'Léa')
      await flush()
      expect(nameField(panel).value).toBe('Léa')
      expect(error(panel).textContent).toBe('Un bénévole avec le nom "X" existe déjà.')
      expect(nameField(panel).getAttribute('aria-invalid')).toBe('true')
      expect(toast).not.toHaveBeenCalled()
    })

    it('a late refusal leaves the text typed since, and stays shown when the next name is accepted', async () => {
      const { send, calls } = manualSend()
      const { panel } = mount(send)
      add(panel, 'Léa')
      add(panel, 'Zoé')
      typeIn(nameField(panel), 'An')
      calls[0]!.reject('Un bénévole avec le nom "Léa" existe déjà.')
      await flush()
      calls[1]!.resolve()
      await flush()
      expect(nameField(panel).value).toBe('An')
      expect(error(panel).textContent).toBe('Un bénévole avec le nom "Léa" existe déjà.')
    })

    it('announces nothing before the server agrees', async () => {
      const { send, calls } = manualSend()
      const { panel, toast } = mount(send)
      add(panel, 'Zoé')
      panel.view = withPeople({ id: 'zoe', name: 'Zoé' })
      await flush()
      expect(nameField(panel).value).toBe('')
      expect(toast).not.toHaveBeenCalled()
      calls[0]!.resolve()
      await flush()
      expect(toast).toHaveBeenCalledTimes(1)
      expect(toast.mock.calls[0]![0]).toMatchObject({ message: 'Zoé ajouté·e', actionLabel: 'Voir la fiche' })
    })
  })

  describe('several refusals', () => {
    const taken = (name: string) => `Un bénévole avec le nom "${name}" existe déjà.`

    it('two pending names both refused: both reasons are shown, each name comes back in turn', async () => {
      const { send, calls } = manualSend()
      const { panel } = mount(send)
      add(panel, 'Léa')
      add(panel, 'Paul Roy')
      calls[0]!.reject(taken('Léa'))
      calls[1]!.reject(taken('Paul Roy'))
      await flush()
      expect(nameField(panel).value).toBe('Léa')
      expect(error(panel).textContent).toBe(`${taken('Léa')} ${taken('Paul Roy')}`)
      add(panel, 'Léa Martin')
      expect(send).toHaveBeenLastCalledWith('CreateVolunteer', { name: 'Léa Martin' })
      expect(nameField(panel).value).toBe('Paul Roy')
      expect(error(panel).textContent).toBe(taken('Paul Roy'))
      add(panel, 'Paul Roy 2')
      expect(nameField(panel).value).toBe('')
      expect(error(panel).textContent).toBe('')
      expect(nameField(panel).hasAttribute('aria-invalid')).toBe(false)
    })

    it('changing the name given back drops its reason only, and leaves the field to whoever types', async () => {
      const { send, calls } = manualSend()
      const { panel } = mount(send)
      add(panel, 'Léa')
      add(panel, 'Paul Roy')
      calls[0]!.reject(taken('Léa'))
      calls[1]!.reject(taken('Paul Roy'))
      await flush()
      typeIn(nameField(panel), '')
      expect(nameField(panel).value).toBe('')
      expect(error(panel).textContent).toBe(taken('Paul Roy'))
      add(panel, 'Zoé')
      expect(nameField(panel).value).toBe('Paul Roy')
    })

    it('selects the name given back, so typing the next one replaces it', async () => {
      const { panel } = mount(vi.fn().mockRejectedValue(new Error(taken('Léa'))))
      add(panel, 'Léa')
      await flush()
      expect([nameField(panel).selectionStart, nameField(panel).selectionEnd]).toEqual([0, 3])
    })

    it('brings the reason in view for whoever is in the field, not for someone typing the list', async () => {
      const { send, calls } = manualSend()
      const { panel } = mount(send)
      const scrolled: Element[] = []
      for (const e of [error(panel), nameField(panel)]) e.scrollIntoView = () => { scrolled.push(e) }
      add(panel, 'Léa')
      add(panel, 'Paul Roy')
      calls[0]!.reject(taken('Léa'))
      await flush()
      expect(scrolled).toEqual([error(panel), nameField(panel)])
      area(panel).focus()
      calls[1]!.reject(taken('Paul Roy'))
      await flush()
      expect(scrolled).toHaveLength(2)
      expect(document.activeElement).toBe(area(panel))
    })

    it('says which name a reason is about when the reason does not quote it', async () => {
      const { send, calls } = manualSend()
      const { panel } = mount(send)
      add(panel, 'Léa')
      add(panel, 'Paul Roy')
      typeIn(nameField(panel), 'An')
      calls[0]!.reject('boom')
      calls[1]!.reject('boom')
      await flush()
      expect(nameField(panel).value).toBe('An')
      expect(error(panel).textContent).toBe('Léa : Action impossible. Paul Roy : Action impossible.')
      add(panel, 'Ana')
      expect(nameField(panel).value).toBe('Léa')
    })

    it('an emptied field drops the name given back and gives the next one', async () => {
      const { send, calls } = manualSend()
      const { panel } = mount(send)
      add(panel, 'Léa')
      add(panel, 'Paul Roy')
      calls[0]!.reject(taken('Léa'))
      calls[1]!.reject(taken('Paul Roy'))
      await flush()
      add(panel, '')
      expect(nameField(panel).value).toBe('Paul Roy')
      add(panel, '')
      expect(error(panel).textContent).toBe('Indique un nom.')
      expect(send).toHaveBeenCalledTimes(2)
    })
  })

  describe('refused while the panel is closed', () => {
    const taken = (name: string) => `Un bénévole avec le nom "${name}" existe déjà.`

    it('says it in a toast that spares an open « Annuler », and keeps the name in the field', async () => {
      const { send, calls } = manualSend()
      const { panel, toast } = mount(send)
      const parent = panel.parentElement!
      add(panel, 'Léa')
      panel.remove()
      calls[0]!.reject(taken('Léa'))
      await flush()
      expect(toast.mock.calls).toEqual([[{
        message: 'Léa n\'a pas été ajouté·e : un bénévole avec le nom "Léa" existe déjà.', waitForAction: true,
      }]])
      parent.append(panel)
      expect(nameField(panel).value).toBe('Léa')
      expect(error(panel).textContent).toBe(taken('Léa'))
    })

    it('says several refusals in one toast, once every answer is there: a toast would replace the one before', async () => {
      const { send, calls } = manualSend()
      const { panel, toast } = mount(send)
      for (const name of ['Léa', 'Paul Roy', 'Zoé']) add(panel, name)
      panel.remove()
      calls[0]!.reject(taken('Léa'))
      calls[1]!.reject(taken('Paul Roy'))
      await flush()
      expect(toast).not.toHaveBeenCalled()
      calls[2]!.resolve()
      await flush()
      expect(toast.mock.calls.map(([o]) => [o.message, o.waitForAction])).toEqual([
        ['Zoé ajouté·e', true],
        ['2 bénévoles n\'ont pas été ajouté·es : Léa, Paul Roy. Rouvre « Ajouter des bénévoles » pour voir pourquoi.', true],
      ])
    })

    it('says nothing more once the panel was reopened, nor for « forbidden », which the shell announces', async () => {
      const { send, calls } = manualSend()
      const { panel, toast } = mount(send)
      const parent = panel.parentElement!
      add(panel, 'Léa')
      add(panel, 'Paul Roy')
      panel.remove()
      calls[0]!.reject(taken('Léa'))
      await flush()
      parent.append(panel)
      panel.remove()
      calls[1]!.reject('forbidden')
      await flush()
      expect(toast).not.toHaveBeenCalled()
    })
  })

  describe('offline', () => {
    it('says in the panel how many additions wait, never « ajouté·e »', async () => {
      const { send, calls } = manualSend()
      const { panel } = mount(send)
      const status = offlineStatus(panel)
      panel.online = false
      expect(status.textContent).toBe('')
      add(panel, 'Ana')
      expect(status.textContent).toBe('Hors ligne : 1 ajout en attente, envoyé au retour de la connexion.')
      add(panel, 'Zoé')
      expect(status.textContent).toBe('Hors ligne : 2 ajouts en attente, envoyés au retour de la connexion.')
      panel.online = true
      expect(status.textContent).toBe('')
      calls[0]!.resolve()
      await flush()
      panel.online = false
      expect(status.textContent).toContain('1 ajout en attente')
      calls[1]!.reject('boom')
      await flush()
      expect(status.textContent).toBe('')
      expect(offlineStatus(panel)).toBe(status)
    })

    it('knows the connection given before it is first shown', () => {
      const panel = document.createElement('add-volunteers-drawer') as AddVolunteersDrawer
      panel.send = () => new Promise(() => {})
      panel.online = false
      document.body.append(panel)
      add(panel, 'Ana')
      expect(offlineStatus(panel).textContent).toContain('1 ajout en attente')
    })
  })

  describe('« Voir la fiche »', () => {
    it('offers the sheet of the person just added, not of a namesake', async () => {
      const { panel, toast, opened } = mount()
      add(panel, 'Léa')
      await flush()
      expect(toast.mock.calls[0]![0]).toMatchObject({ message: 'Léa ajouté·e', actionLabel: 'Voir la fiche' })
      panel.view = withPeople({ id: 'lea2', name: 'Léa' })
      expect(opened).toEqual([])
      toast.mock.calls[0]![0].onAction!()
      expect(opened).toEqual(['lea2'])
    })

    it('clicked before the state arrived: opens once the person is there, only once', async () => {
      const { panel, toast, opened } = mount()
      add(panel, 'Léa')
      await flush()
      toast.mock.calls[0]![0].onAction!()
      panel.view = { ...fixtureA }
      expect(opened).toEqual([])
      panel.view = withPeople({ id: 'lea2', name: 'Léa' })
      panel.view = withPeople({ id: 'lea2', name: 'Léa' })
      expect(opened).toEqual(['lea2'])
    })

    it('finds the name as the server stored it, spaces collapsed', async () => {
      const { panel, toast, opened } = mount()
      add(panel, 'Zoé   Blanc')
      await flush()
      panel.view = withPeople({ id: 'zoe', name: 'Zoé Blanc' })
      toast.mock.calls[0]![0].onAction!()
      expect(opened).toEqual(['zoe'])
    })

    it.each([
      ['one state each', [['z1'], ['z1', 'z2']]],
      ['a single state for both', [['z1', 'z2']]],
    ])('two quick adds of the same name open two sheets (%s)', async (_, states) => {
      const { panel, toast, opened } = mount()
      add(panel, 'Zoé')
      add(panel, 'Zoé')
      await flush()
      for (const ids of states) panel.view = withPeople(...ids.map(id => ({ id, name: 'Zoé' })))
      for (const [options] of toast.mock.calls) options.onAction!()
      expect(opened).toEqual(['z1', 'z2'])
    })

    it('a namesake hidden by a pending deletion, then restored, is not the person added', async () => {
      const { panel, toast, opened } = mount()
      panel.view = { ...fixtureA, volunteers: fixtureA.volunteers.filter(v => v.id !== 'lea') }
      add(panel, 'Léa')
      await flush()
      toast.mock.calls[0]![0].onAction!()
      panel.view = fixtureA
      expect(opened).toEqual([])
      panel.view = withPeople({ id: 'lea2', name: 'Léa' })
      expect(opened).toEqual(['lea2'])
    })

    it('a namesake added by someone else while this one was waiting (offline) is not the person added', async () => {
      const { send, calls } = manualSend()
      const { panel, toast, opened } = mount(send)
      add(panel, 'Zoé')
      const other = { id: 'other', name: 'Zoé' }
      panel.view = withPeople(other)
      calls[0]!.resolve()
      await flush()
      toast.mock.calls[0]![0].onAction!()
      expect(opened).toEqual([])
      panel.view = withPeople(other, { id: 'mine', name: 'Zoé' })
      expect(opened).toEqual(['mine'])
    })

    it('already added before the connection was lost: opens the person of the state already received', async () => {
      const { send, calls } = manualSend()
      const { panel, toast, opened } = mount(send)
      add(panel, 'Zoé')
      panel.view = withPeople({ id: 'mine', name: 'Zoé' })
      calls[0]!.resolve({ duplicate: true })
      await flush()
      toast.mock.calls[0]![0].onAction!()
      expect(opened).toEqual(['mine'])
    })

    it('still works once the panel is closed', async () => {
      const { panel, toast, opened } = mount()
      add(panel, 'Zoé')
      await flush()
      panel.remove()
      toast.mock.calls[0]![0].onAction!()
      panel.view = withPeople({ id: 'zoe', name: 'Zoé' })
      expect(opened).toEqual(['zoe'])
    })
  })

  describe('« Coller une liste »', () => {
    it('knows the existing names and sends through the panel', async () => {
      const { panel, send, toast } = mount()
      typeIn(area(panel), 'Léa\n\n  léa \nTom\nZoé\nAna')
      expect(panel.querySelector('bulk-add-volunteers [role="status"]')!.textContent).toBe('2 nouveaux, 3 déjà présents, 1 ligne vide')
      submitList(panel).click()
      await flush()
      expect(send.mock.calls.map(c => c[1])).toEqual([{ name: 'Zoé' }, { name: 'Ana' }])
      expect(toast).toHaveBeenCalledWith({ message: '2 bénévoles ajouté·es', waitForAction: true })
    })
  })

  it('keeps the text of both parts and the focus when a state arrives, and the text after closing', () => {
    const { panel } = mount()
    typeIn(area(panel), 'Ana\nZoé')
    nameField(panel).focus()
    typeIn(nameField(panel), 'Zo')
    panel.view = { ...fixtureA }
    expect(document.activeElement).toBe(nameField(panel))
    const parent = panel.parentElement!
    panel.remove()
    panel.view = { ...fixtureA }
    parent.append(panel)
    expect([nameField(panel).value, area(panel).value]).toEqual(['Zo', 'Ana\nZoé'])
  })

  it('focusName puts the focus in the first field', () => {
    const { panel } = mount()
    panel.focusName()
    expect(document.activeElement).toBe(nameField(panel))
  })

  describe('a11y', () => {
    beforeAll(() => { axe.configure({ rules: [{ id: 'color-contrast', enabled: false }] }) })

    it('has no axe violation and no style attribute', async () => {
      const { panel } = mount()
      addButton(panel).click()
      const res = await axe.run(panel, { rules: { 'color-contrast': { enabled: false } } })
      expect(res.violations).toEqual([])
      expect(panel.querySelectorAll('[style]')).toHaveLength(0)
    })
  })
})
