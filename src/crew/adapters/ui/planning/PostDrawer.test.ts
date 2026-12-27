import { afterEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './PostDrawer'
import type { PostDrawer } from './PostDrawer'
import { fixtureA } from '../../../application/planning/fixtureA'
import type { CrewView } from '../../../application/planning/CrewView'

const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))

function mount(postId: string | null, view: CrewView = fixtureA, send = vi.fn().mockResolvedValue({})) {
  const drawer = document.createElement('post-drawer') as PostDrawer
  drawer.send = send
  const deletions = { request: vi.fn() }
  drawer.deletions = deletions
  drawer.view = view
  drawer.postId = postId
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

function blur(el: HTMLElement) {
  el.dispatchEvent(new Event('blur'))
}

function errorOf(drawer: PostDrawer, label: string) {
  return input(drawer, label).closest('.ds-field')!.querySelector('.ds-field__error')!.textContent
}

afterEach(() => document.body.replaceChildren())

describe('PostDrawer', () => {
  const sections = (drawer: PostDrawer) => [...drawer.querySelectorAll<HTMLElement>('section.ds-section')]

  it('is a column of named sections', () => {
    const { drawer } = mount('bar')
    const content = drawer.lastElementChild!
    expect(content.classList.contains('ds-sections')).toBe(true)
    const [fields, slots, copy, remove] = [...content.children]
    expect(content.children).toHaveLength(4)
    expect(fields!.classList.contains('ds-stack')).toBe(true)
    expect([...fields!.querySelectorAll('label')].map(l => l.textContent)).toEqual(['Nom', 'Minimum', 'Lieu'])
    expect(sections(drawer)).toEqual([slots, copy])
    const titles = sections(drawer).map(s => s.querySelector(`#${s.getAttribute('aria-labelledby')}`)!)
    expect(titles.map(t => [t.tagName, t.textContent])).toEqual([['H3', 'Créneaux'], ['H3', 'Copier des créneaux']])
    expect(slots!.contains(button(drawer, '+ Ajouter un créneau'))).toBe(true)
    expect(slots!.querySelector('.ds-notice')).not.toBeNull()
    expect(remove!.contains(button(drawer, 'Supprimer le poste'))).toBe(true)
  })

  it('keeps the offline status 8px under « Lieu », without a gap when empty', () => {
    const status = mount(null).drawer.querySelector('[role="status"]')!
    expect(status.parentElement!.className).toBe('ds-stack ds-stack--tight')
  })

  it('puts « Copier » on the row of its select, the error under it', () => {
    const { drawer } = mount('bar')
    const select = input(drawer, 'Copier les créneaux de…')
    const row = select.closest('.ds-field__row')!
    expect([...row.children]).toEqual([select, button(drawer, 'Copier')])
    button(drawer, 'Copier').click()
    expect(row.nextElementSibling!.textContent).toBe('Choisis un poste.')
  })

  it('shows the slots and the copy only once the post exists', async () => {
    const created = (min: number): CrewView => ({
      ...fixtureA, posts: [...fixtureA.posts, { id: 'new', name: 'Buvette', minVolunteers: min, location: '', slots: [] }],
    })
    const { drawer, send } = mount(null)
    const parts = [...sections(drawer), button(drawer, 'Supprimer le poste')]
    const shown = () => parts.map(p => p.closest('[hidden]') === null)
    expect(shown()).toEqual([false, false, false])
    type(input(drawer, 'Nom'), 'Buvette')
    input(drawer, 'Nom').focus()
    input(drawer, 'Minimum').focus()
    type(input(drawer, 'Minimum'), '4')
    await flush()
    expect(shown()).toEqual([false, false, false])
    drawer.view = created(1)
    expect(shown()).toEqual([true, true, true])
    expect(parts.every(p => p.isConnected)).toBe(true)
    expect(document.activeElement).toBe(input(drawer, 'Minimum'))
    expect(input(drawer, 'Minimum').value).toBe('4')
    input(drawer, 'Minimum').blur()
    expect(send).toHaveBeenLastCalledWith('UpdatePostMinVolunteers', { postId: 'new', minVolunteers: 4 })
  })

  it('saves what was typed and left while the post was being created', async () => {
    const { drawer, send } = mount(null)
    type(input(drawer, 'Nom'), 'Buvette')
    blur(input(drawer, 'Nom'))
    type(input(drawer, 'Nom'), 'Buvette nord')
    blur(input(drawer, 'Nom'))
    type(input(drawer, 'Minimum'), '4')
    blur(input(drawer, 'Minimum'))
    await flush()
    expect(send).toHaveBeenCalledTimes(1)
    drawer.view = { ...fixtureA, posts: [...fixtureA.posts, { id: 'new', name: 'Buvette', minVolunteers: 1, location: '', slots: [] }] }
    expect(send.mock.calls.slice(1)).toEqual([
      ['UpdatePostName', { postId: 'new', name: 'Buvette nord' }],
      ['UpdatePostMinVolunteers', { postId: 'new', minVolunteers: 4 }],
    ])
    expect(input(drawer, 'Nom').value).toBe('Buvette nord')
    expect(input(drawer, 'Minimum').value).toBe('4')
  })

  it('prefills the fields of an existing post', () => {
    const { drawer } = mount('bar')
    expect(input(drawer, 'Nom').value).toBe('Bar')
    expect(input(drawer, 'Minimum').value).toBe('3')
    expect(input(drawer, 'Lieu').value).toBe('Grande salle')
    expect(drawer.textContent).toContain('Ex. Grande tente, côté scène')
    const items = [...drawer.querySelectorAll('li')].map(li => li.textContent)
    expect(items.some(t => t?.startsWith('Sam 18:00–20:00'))).toBe(true)
  })

  it('sends UpdatePostLocation on blur when the location changed, nothing if unchanged', () => {
    const { drawer, send } = mount('bar')
    const lieu = input(drawer, 'Lieu')
    blur(lieu)
    expect(send).not.toHaveBeenCalled()
    type(lieu, 'Grande tente')
    blur(lieu)
    expect(send).toHaveBeenCalledWith('UpdatePostLocation', { postId: 'bar', location: 'Grande tente' })
  })

  it('sends UpdatePostName and UpdatePostMinVolunteers on blur', () => {
    const { drawer, send } = mount('bar')
    type(input(drawer, 'Nom'), 'Bar central')
    blur(input(drawer, 'Nom'))
    type(input(drawer, 'Minimum'), '4')
    blur(input(drawer, 'Minimum'))
    expect(send).toHaveBeenCalledWith('UpdatePostName', { postId: 'bar', name: 'Bar central' })
    expect(send).toHaveBeenCalledWith('UpdatePostMinVolunteers', { postId: 'bar', minVolunteers: 4 })
  })

  it('shows the rejection of a field save in that field error', async () => {
    const send = vi.fn().mockRejectedValue(new Error('Post not found: bar'))
    const { drawer } = mount('bar', fixtureA, send)
    type(input(drawer, 'Nom'), 'Cuisine')
    blur(input(drawer, 'Nom'))
    await flush()
    const nom = input(drawer, 'Nom')
    const err = drawer.querySelector(`#${nom.getAttribute('aria-describedby')!.split(' ').pop()}`)!
    expect(err.textContent).toContain("Cet élément n'existe plus.")
    expect(nom.getAttribute('aria-invalid')).toBe('true')
  })

  it('new post: creates once, on name blur, with the minimum; « Lieu » waits for the post', async () => {
    const { drawer, send } = mount(null)
    expect(input(drawer, 'Minimum').value).toBe('1')
    expect(input(drawer, 'Lieu').disabled).toBe(true)
    blur(input(drawer, 'Nom'))
    expect(send).not.toHaveBeenCalled()
    type(input(drawer, 'Nom'), 'Parking')
    blur(input(drawer, 'Nom'))
    expect(send).toHaveBeenCalledWith('CreatePost', { name: 'Parking', minVolunteers: 1 })
    await flush()
    // a second blur does not create twice
    blur(input(drawer, 'Nom'))
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('new post: adopts the id that newly appears with that name', async () => {
    const { drawer, send } = mount(null)
    const headings = vi.fn()
    drawer.addEventListener('heading-change', e => headings((e as CustomEvent).detail.heading))
    type(input(drawer, 'Minimum'), '2')
    type(input(drawer, 'Nom'), 'Parking')
    blur(input(drawer, 'Nom'))
    expect(send).toHaveBeenCalledWith('CreatePost', { name: 'Parking', minVolunteers: 2 })
    await flush()
    // the old fixture already has a post named Parking: it must not be adopted
    drawer.view = fixtureA
    expect(drawer.postId).toBeNull()
    drawer.view = {
      ...fixtureA,
      posts: [...fixtureA.posts, { id: 'parking-2', name: 'Parking', minVolunteers: 2, location: '', slots: [] }],
    }
    expect(drawer.postId).toBe('parking-2')
    expect(input(drawer, 'Lieu').disabled).toBe(false)
    expect(headings).toHaveBeenLastCalledWith('Parking')
    type(input(drawer, 'Lieu'), 'Nord')
    blur(input(drawer, 'Lieu'))
    expect(send).toHaveBeenLastCalledWith('UpdatePostLocation', { postId: 'parking-2', location: 'Nord' })
  })

  describe('« Nom » of a new post', () => {
    const HINT = 'Le poste est créé dès que tu valides son nom. Tu pourras ensuite ajouter ses créneaux.'
    const created: CrewView = {
      ...fixtureA, posts: [...fixtureA.posts, { id: 'new', name: 'Buvette', minVolunteers: 1, location: '', slots: [] }],
    }
    const enter = (el: HTMLElement) => {
      const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
      el.dispatchEvent(e)
      return e
    }
    const description = (drawer: PostDrawer) =>
      input(drawer, 'Nom').getAttribute('aria-describedby')!.split(' ').map(id => drawer.querySelector(`#${id}`)?.textContent)

    it('says how to go on until the post exists', async () => {
      const { drawer } = mount(null)
      expect(description(drawer)).toEqual([HINT, ''])
      type(input(drawer, 'Nom'), 'Buvette')
      input(drawer, 'Nom').focus()
      enter(input(drawer, 'Nom'))
      await flush()
      expect(drawer.textContent).toContain(HINT)
      drawer.view = created
      expect(drawer.textContent).not.toContain(HINT)
      expect(description(drawer)).toEqual([''])
      expect(document.activeElement).toBe(input(drawer, 'Nom'))
    })

    it('has no such hint for an existing post', () => {
      expect(mount('bar').drawer.textContent).not.toContain(HINT)
    })

    it('Enter creates the post once, even twice or followed by leaving the field, and keeps the focus', async () => {
      // Never answered: as offline.
      const { drawer, send } = mount(null, fixtureA, vi.fn(() => new Promise(() => {})) as never)
      const nom = input(drawer, 'Nom')
      nom.focus()
      type(nom, 'Buvette')
      expect(enter(nom).defaultPrevented).toBe(true)
      expect(send.mock.calls).toEqual([['CreatePost', { name: 'Buvette', minVolunteers: 1 }]])
      expect(document.activeElement).toBe(nom)
      enter(nom)
      await flush()
      nom.blur()
      expect(send).toHaveBeenCalledTimes(1)
    })

    it('Enter without a name asks for it, until one is typed', () => {
      const { drawer, send } = mount(null)
      const nom = input(drawer, 'Nom')
      nom.focus()
      type(nom, '  ')
      enter(nom)
      expect(errorOf(drawer, 'Nom')).toBe('Indique un nom.')
      expect(nom.getAttribute('aria-invalid')).toBe('true')
      expect(document.activeElement).toBe(nom)
      expect(send).not.toHaveBeenCalled()
      type(nom, 'B')
      expect(errorOf(drawer, 'Nom')).toBe('')
      expect(nom.hasAttribute('aria-invalid')).toBe(false)
    })

    it('a refused creation can be sent again with Enter', async () => {
      const { drawer, send } = mount(null, fixtureA, vi.fn().mockRejectedValue(new Error('boom')))
      type(input(drawer, 'Nom'), 'Buvette')
      enter(input(drawer, 'Nom'))
      await flush()
      expect(errorOf(drawer, 'Nom')).toBe('Action impossible.')
      enter(input(drawer, 'Nom'))
      expect(send).toHaveBeenCalledTimes(2)
    })

    it('once the post exists, Enter renames it, once even when blur follows; the old name can be put back', () => {
      const { drawer, send } = mount('bar')
      const nom = input(drawer, 'Nom')
      nom.focus()
      type(nom, 'Bar central')
      enter(nom)
      nom.blur()
      expect(send.mock.calls).toEqual([['UpdatePostName', { postId: 'bar', name: 'Bar central' }]])
      type(nom, 'Bar')
      enter(nom)
      expect(send).toHaveBeenLastCalledWith('UpdatePostName', { postId: 'bar', name: 'Bar' })
    })
  })

  describe('a rename not answered yet', () => {
    const pass = (el: HTMLElement) => { el.focus(); el.blur() }
    function renaming() {
      let answer!: { resolve: (value: unknown) => void; reject: (err: Error) => void }
      const mounted = mount('bar', fixtureA, vi.fn(() => new Promise((resolve, reject) => { answer = { resolve, reject } })) as never)
      const nom = input(mounted.drawer, 'Nom')
      type(nom, 'Bar central')
      pass(nom)
      return { ...mounted, nom, answer }
    }
    const RENAME = ['UpdatePostName', { postId: 'bar', name: 'Bar central' }]

    it('is not undone by a state received meanwhile, then going through « Nom »', () => {
      const { drawer, send, nom } = renaming()
      drawer.view = { ...fixtureA }
      expect(nom.value).toBe('Bar central')
      pass(nom)
      expect(send.mock.calls).toEqual([RENAME])
      expect(nom.value).toBe('Bar central')
    })

    it('refused: keeps what was typed with its error, and can be sent again', async () => {
      const { drawer, send, nom, answer } = renaming()
      drawer.view = { ...fixtureA }
      answer.reject(new Error('boom'))
      await flush()
      drawer.view = { ...fixtureA }
      expect(nom.value).toBe('Bar central')
      expect(errorOf(drawer, 'Nom')).toBe('Action impossible.')
      pass(nom)
      expect(send.mock.calls).toEqual([RENAME, RENAME])
    })

    it('refused, then the current name put back: the error goes away and nothing is sent', async () => {
      const { drawer, send, nom, answer } = renaming()
      answer.reject(new Error('boom'))
      await flush()
      type(nom, 'Bar')
      pass(nom)
      expect(errorOf(drawer, 'Nom')).toBe('')
      expect(send).toHaveBeenCalledTimes(1)
    })

    it('accepted: the field follows the received name again', async () => {
      const { drawer, nom, answer } = renaming()
      answer.resolve({})
      await flush()
      drawer.view = { ...fixtureA, posts: fixtureA.posts.map(p => p.id === 'bar' ? { ...p, name: 'Buvette' } : p) }
      expect(nom.value).toBe('Buvette')
    })
  })

  describe('« Minimum » and « Lieu » follow the same rule as « Nom »', () => {
    const leave = (el: HTMLInputElement, value: string) => { el.focus(); type(el, value); el.blur() }
    const bar = (change: object): CrewView => ({ ...fixtureA, posts: fixtureA.posts.map(p => p.id === 'bar' ? { ...p, ...change } : p) })
    const never = () => vi.fn(() => new Promise(() => {})) as never
    const TOO_LONG = 'x'.repeat(121)
    const LOCATION_REFUSED = 'Le lieu ne doit pas dépasser 120 caractères.'

    it.each([
      ['Minimum', '5', ['UpdatePostMinVolunteers', { postId: 'bar', minVolunteers: 5 }], { minVolunteers: 5 }],
      ['Lieu', 'Nord', ['UpdatePostLocation', { postId: 'bar', location: 'Nord' }], { location: 'Nord' }],
    ])('%s sent and not answered yet is neither reverted by a state nor sent back', (label, value, command, change) => {
      const { drawer, send } = mount('bar', fixtureA, never())
      const control = input(drawer, label)
      leave(control, value)
      drawer.view = { ...fixtureA }
      expect(control.value).toBe(value)
      control.focus()
      drawer.view = bar(change)
      control.blur()
      expect(control.value).toBe(value)
      expect(send.mock.calls).toEqual([command])
    })

    it.each([
      ['Minimum', '0', "Le minimum doit être un nombre entier d'au moins 1."],
      ['Lieu', TOO_LONG, LOCATION_REFUSED],
      ['Nom', '', 'Le nom est obligatoire.'],
    ])('%s refused: what was typed stays with its error when a state arrives', (label, value, message) => {
      const { drawer, send } = mount('bar')
      leave(input(drawer, label), value)
      drawer.view = { ...fixtureA }
      expect(input(drawer, label).value).toBe(value)
      expect(errorOf(drawer, label)).toBe(message)
      expect(send).not.toHaveBeenCalled()
    })

    it('a place refused before the post exists stays too', async () => {
      const { drawer } = mount(null)
      leave(input(drawer, 'Nom'), 'Buvette')
      leave(input(drawer, 'Lieu'), TOO_LONG)
      await flush()
      const created = { ...fixtureA, posts: [...fixtureA.posts, { id: 'new', name: 'Buvette', minVolunteers: 1, location: '', slots: [] }] }
      drawer.view = created
      drawer.view = { ...created }
      expect(input(drawer, 'Lieu').value).toBe(TOO_LONG)
      expect(errorOf(drawer, 'Lieu')).toBe(LOCATION_REFUSED)
    })

    it.each([
      ['Nom', { name: 'Bar nord' }, 'Bar nord'], ['Minimum', { minVolunteers: 7 }, '7'], ['Lieu', { location: 'Sud' }, 'Sud'],
    ])('%s entered and left without typing never undoes a change received meanwhile, and shows it', (label, change, value) => {
      const { drawer, send } = mount('bar')
      input(drawer, label).focus()
      drawer.view = bar(change)
      input(drawer, label).blur()
      expect(send).not.toHaveBeenCalled()
      expect(input(drawer, label).value).toBe(value)
    })
  })

  it('Jour is always a select of the festival days', () => {
    const { drawer } = mount('bar')
    button(drawer, '+ Ajouter un créneau').click()
    const jour = input(drawer, 'Jour')
    expect(jour.tagName).toBe('SELECT')
    expect(jour.classList.contains('ds-field__input')).toBe(true)
    expect([...(jour as unknown as HTMLSelectElement).options].map(o => o.value)).toEqual(['vendredi', 'samedi', 'dimanche'])
  })

  it('without festival days: an info notice with a link to the edition replaces the slot form and button', () => {
    const { drawer } = mount('bar', { ...fixtureA, editionDays: [] })
    expect(drawer.querySelector<HTMLElement>('[data-key="slot-add"]')!.hidden).toBe(true)
    const notice = drawer.querySelector<HTMLElement>('.ds-notice--info')!
    expect(notice.hidden).toBe(false)
    expect(notice.textContent).toContain("Indique d'abord les jours du festival.")
    const link = notice.querySelector('a')!
    expect(link.textContent).toBe("Configurer l'édition")
    expect(link.getAttribute('href')).toBe('/admin.html#edition')
    expect(drawer.querySelector('select[data-key="slot-field:day"]')).toBeNull()
  })

  it('with festival days there is no notice', () => {
    const { drawer } = mount('bar')
    expect(drawer.querySelector<HTMLElement>('.ds-notice')!.hidden).toBe(true)
    expect(drawer.querySelector<HTMLElement>('[data-key="slot-add"]')!.hidden).toBe(false)
  })

  it('editing a legacy slot on a non-festival day preselects nothing and asks for the day', () => {
    const legacy: CrewView = {
      ...fixtureA,
      posts: fixtureA.posts.map(p => p.id === 'bar'
        ? { ...p, slots: [{ ...p.slots[0], window: { ...p.slots[0].window, day: 'lundi' } }, ...p.slots.slice(1)] }
        : p),
    }
    const { drawer, send } = mount('bar', legacy)
    const slotId = legacy.posts.find(p => p.id === 'bar')!.slots[0].id
    drawer.querySelector<HTMLElement>(`[data-key="slot-edit:${slotId}"]`)!.click()
    const jour = input(drawer, 'Jour') as unknown as HTMLSelectElement
    expect(jour.value).toBe('')
    expect([...jour.options].map(o => o.value)).not.toContain('lundi')
    button(drawer, 'Enregistrer').click()
    expect(send).not.toHaveBeenCalled()
    expect(errorOf(drawer, 'Jour')).toBe('Indique le jour.')
  })

  it('shows a server refusal about the day in French under Jour', async () => {
    const send = vi.fn().mockRejectedValue(new Error('Ce jour ne fait pas partie du festival.'))
    const { drawer } = mount('bar', fixtureA, send)
    button(drawer, '+ Ajouter un créneau').click()
    type(input(drawer, 'Début'), '09:00')
    type(input(drawer, 'Fin'), '10:00')
    button(drawer, 'Ajouter').click()
    await flush()
    expect(errorOf(drawer, 'Jour')).toBe('Ce jour ne fait pas partie du festival.')
  })

  it('adds a slot and preselects the last added day next time', async () => {
    const { drawer, send } = mount('bar')
    button(drawer, '+ Ajouter un créneau').click()
    type(input(drawer, 'Jour'), 'samedi')
    type(input(drawer, 'Début'), '20:00')
    type(input(drawer, 'Fin'), '22:00')
    button(drawer, 'Ajouter').click()
    expect(send).toHaveBeenCalledWith('AddSlotToPost',
      { postId: 'bar', day: 'samedi', startTime: '20:00', endTime: '22:00' })
    await flush()
    expect(drawer.querySelector('[data-key="slot-field:day"]')).toBeNull() // form closed
    button(drawer, '+ Ajouter un créneau').click()
    expect((input(drawer, 'Jour') as unknown as HTMLSelectElement).value).toBe('samedi')
  })

  it('names slot buttons with their hours and asks to delete through deletions', () => {
    const { drawer, deletions } = mount('bar')
    const del = drawer.querySelector<HTMLButtonElement>('[aria-label="Supprimer le créneau samedi 18:00–20:00"]')!
    expect(del.textContent).toBe('Supprimer')
    expect(drawer.querySelector('[aria-label="Modifier le créneau samedi 18:00–20:00"]')!.textContent).toBe('Modifier')
    del.click()
    expect(deletions.request).toHaveBeenCalledWith({ kind: 'slot', postId: 'bar', id: 'bar-sam-18' }, 'Créneau supprimé', 'Créneau samedi 18:00–20:00 (Bar) non supprimé')
    button(drawer, 'Supprimer le poste').click()
    expect(deletions.request).toHaveBeenLastCalledWith({ kind: 'post', id: 'bar' }, 'Poste supprimé', 'Poste « Bar » non supprimé')
    expect(button(drawer, 'Supprimer le poste').classList.contains('ds-button--danger')).toBe(true)
  })

  it('edits a slot in place, prefilled, and saves with UpdateSlotInPost', async () => {
    const { drawer, send } = mount('bar')
    drawer.querySelector<HTMLButtonElement>('[aria-label="Modifier le créneau samedi 18:00–20:00"]')!.click()
    expect((input(drawer, 'Jour') as unknown as HTMLSelectElement).value).toBe('samedi')
    expect(input(drawer, 'Début').value).toBe('18:00')
    expect(input(drawer, 'Fin').value).toBe('20:00')
    type(input(drawer, 'Fin'), '21:00')
    button(drawer, 'Enregistrer').click()
    expect(send).toHaveBeenCalledWith('UpdateSlotInPost',
      { postId: 'bar', slotId: 'bar-sam-18', day: 'samedi', startTime: '18:00', endTime: '21:00' })
    await flush()
    expect(drawer.querySelector('[data-key="slot-save"]')).toBeNull()
  })

  it('shows a ConflictError as « <nom> serait sur deux créneaux… » under the slot, cleared on success', async () => {
    const send = vi.fn()
      .mockRejectedValueOnce(new Error('Volunteer lea already has a slot overlapping samedi 18:00-21:00'))
      .mockResolvedValue({})
    const { drawer } = mount('bar', fixtureA, send)
    const edit = drawer.querySelector<HTMLButtonElement>('[aria-label="Modifier le créneau samedi 18:00–20:00"]')!
    edit.click()
    type(input(drawer, 'Fin'), '21:00')
    button(drawer, 'Enregistrer').click()
    await flush()
    const li = drawer.querySelector('[data-key="slot-save"]')!.closest('li')!
    const error = li.querySelector('.ds-field__error')!
    expect(error.textContent).toContain('Léa serait sur deux créneaux en même temps.')
    expect(li.querySelectorAll('.ds-field__error').length).toBe(3)
    button(drawer, 'Enregistrer').click()
    await flush()
    expect(drawer.textContent).not.toContain('serait sur deux créneaux')
  })

  it('announces a slot refusal in the pre-existing live region and focuses the described Jour field', async () => {
    const send = vi.fn().mockRejectedValue(new Error('Volunteer lea already has a slot overlapping samedi 18:00-21:00'))
    const { drawer } = mount('bar', fixtureA, send)
    drawer.querySelector<HTMLButtonElement>('[aria-label="Modifier le créneau samedi 18:00–20:00"]')!.click()
    const li = drawer.querySelector('[data-key="slot-save"]')!.closest('li')!
    const region = li.querySelector('.ds-field__error')!
    expect(region.textContent).toBe('')
    button(drawer, 'Enregistrer').click()
    await flush()
    expect(li.isConnected).toBe(true)
    expect(li.querySelector('.ds-field__error')).toBe(region)
    expect(region.textContent).toContain('Léa serait sur deux créneaux en même temps.')
    const jour = input(drawer, 'Jour')
    expect(document.activeElement).toBe(jour)
    expect(jour.getAttribute('aria-invalid')).toBe('true')
    expect(jour.getAttribute('aria-describedby')!.split(' ')).toContain(region.id)
  })

  it('never shows the word forbidden under the slot', async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error('startTime must be before endTime')).mockRejectedValueOnce(new Error('forbidden'))
    const { drawer } = mount('bar', fixtureA, send)
    button(drawer, '+ Ajouter un créneau').click()
    type(input(drawer, 'Début'), '10:00')
    type(input(drawer, 'Fin'), '11:00')
    button(drawer, 'Ajouter').click()
    await flush()
    expect(drawer.textContent).toContain("L'heure de fin doit suivre l'heure de début.")
    button(drawer, 'Ajouter').click()
    await flush()
    expect(drawer.textContent).not.toContain('forbidden')
    expect(drawer.textContent).not.toContain("L'heure de fin doit suivre")
  })

  describe('field checks before sending (French messages)', () => {
    const MIN = "Le minimum doit être un nombre entier d'au moins 1."

    it.each(['0', '-2', '1.5', ''])('refuses the minimum %j without sending', value => {
      const { drawer, send } = mount('bar')
      type(input(drawer, 'Minimum'), value)
      blur(input(drawer, 'Minimum'))
      expect(send).not.toHaveBeenCalled()
      expect(errorOf(drawer, 'Minimum')).toBe(MIN)
    })

    it('does not create a post whose minimum is invalid', () => {
      const { drawer, send } = mount(null)
      type(input(drawer, 'Minimum'), '0')
      type(input(drawer, 'Nom'), 'Parking')
      blur(input(drawer, 'Nom'))
      expect(send).not.toHaveBeenCalled()
      expect(errorOf(drawer, 'Minimum')).toBe(MIN)
    })

    it('creates the post once the minimum that blocked it is corrected', () => {
      const { drawer, send } = mount(null)
      type(input(drawer, 'Minimum'), '')
      type(input(drawer, 'Nom'), 'Buvette')
      blur(input(drawer, 'Nom'))
      blur(input(drawer, 'Minimum'))
      expect(send).not.toHaveBeenCalled()
      type(input(drawer, 'Minimum'), '2')
      blur(input(drawer, 'Minimum'))
      blur(input(drawer, 'Minimum'))
      expect(send.mock.calls).toEqual([['CreatePost', { name: 'Buvette', minVolunteers: 2 }]])
      expect(errorOf(drawer, 'Minimum')).toBe('')
    })

    it('a minimum left before any name is validated creates nothing', () => {
      const { drawer, send } = mount(null)
      type(input(drawer, 'Nom'), 'Buv')
      type(input(drawer, 'Minimum'), '2')
      blur(input(drawer, 'Minimum'))
      expect(send).not.toHaveBeenCalled()
    })

    it('refuses a location longer than 120 characters without sending', () => {
      const { drawer, send } = mount('bar')
      type(input(drawer, 'Lieu'), 'x'.repeat(121))
      blur(input(drawer, 'Lieu'))
      expect(send).not.toHaveBeenCalled()
      expect(errorOf(drawer, 'Lieu')).toBe('Le lieu ne doit pas dépasser 120 caractères.')
    })

    it('translates a server refusal of the minimum', async () => {
      const { drawer } = mount('bar', fixtureA, vi.fn().mockRejectedValue(new Error('minVolunteers must be a positive integer')))
      type(input(drawer, 'Minimum'), '4')
      blur(input(drawer, 'Minimum'))
      await flush()
      expect(errorOf(drawer, 'Minimum')).toBe(MIN)
    })
  })

  describe('slot form checks before sending', () => {

    it('asks for the missing hours under their fields, sends nothing, focuses Début', () => {
      const { drawer, send } = mount('bar')
      button(drawer, '+ Ajouter un créneau').click()
      button(drawer, 'Ajouter').click()
      expect(send).not.toHaveBeenCalled()
      expect(errorOf(drawer, 'Début')).toBe("Indique l'heure de début.")
      expect(errorOf(drawer, 'Fin')).toBe("Indique l'heure de fin.")
      expect(errorOf(drawer, 'Jour')).toBe('')
      expect(input(drawer, 'Début').getAttribute('aria-invalid')).toBe('true')
      expect(document.activeElement).toBe(input(drawer, 'Début'))
    })

    it('refuses an end not after the start, under Fin', () => {
      const { drawer, send } = mount('bar')
      button(drawer, '+ Ajouter un créneau').click()
      type(input(drawer, 'Début'), '10:00')
      type(input(drawer, 'Fin'), '09:00')
      button(drawer, 'Ajouter').click()
      expect(send).not.toHaveBeenCalled()
      expect(errorOf(drawer, 'Fin')).toBe("L'heure de fin doit suivre l'heure de début.")
    })

    it('keeps the field errors when a new view arrives', () => {
      const { drawer } = mount('bar')
      button(drawer, '+ Ajouter un créneau').click()
      button(drawer, 'Ajouter').click()
      drawer.view = { ...fixtureA }
      expect(errorOf(drawer, 'Début')).toBe("Indique l'heure de début.")
    })
  })

  describe('focus after a slot deletion stays in the drawer', () => {
    const withoutSlots = (...ids: string[]): CrewView => ({
      ...fixtureA,
      posts: fixtureA.posts.map(p => ({ ...p, slots: p.slots.filter(s => !ids.includes(s.id)) })),
    })
    const key = (drawer: PostDrawer, k: string) => drawer.querySelector<HTMLElement>(`[data-key="${k}"]`)!

    it('goes to the next row\'s « Modifier »', () => {
      const { drawer } = mount('bar')
      key(drawer, 'slot-del:bar-sam-18').focus()
      drawer.view = withoutSlots('bar-sam-18')
      expect(document.activeElement).toBe(key(drawer, 'slot-edit:bar-dim-14'))
    })

    it('goes to the previous row\'s « Modifier » when the last row is deleted', () => {
      const { drawer } = mount('bar')
      key(drawer, 'slot-del:bar-dim-14').focus()
      drawer.view = withoutSlots('bar-dim-14')
      expect(document.activeElement).toBe(key(drawer, 'slot-edit:bar-sam-18'))
    })

    it('goes to « + Ajouter un créneau » when no slot is left', () => {
      const { drawer } = mount('bar', withoutSlots('bar-sam-16', 'bar-sam-18'))
      key(drawer, 'slot-del:bar-dim-14').focus()
      drawer.view = withoutSlots('bar-sam-16', 'bar-sam-18', 'bar-dim-14')
      expect(document.activeElement).toBe(button(drawer, '+ Ajouter un créneau'))
    })
  })

  it('copies the slots of another post into this one', () => {
    const { drawer, send } = mount('parking')
    const select = input(drawer, 'Copier les créneaux de…') as unknown as HTMLSelectElement
    const names = [...select.options].map(o => o.textContent)
    expect(names).toContain('Bar')
    expect(names).not.toContain('Parking')
    type(select, 'bar')
    button(drawer, 'Copier').click()
    expect(send).toHaveBeenCalledWith('CopySlotsToPost', { sourcePostId: 'bar', targetPostId: 'parking' })
  })

  it('keeps an open slot form and its focus when a new view arrives', () => {
    const { drawer } = mount('bar')
    button(drawer, '+ Ajouter un créneau').click()
    type(input(drawer, 'Début'), '09:15')
    input(drawer, 'Début').focus()
    drawer.view = { ...fixtureA }
    expect(input(drawer, 'Début').value).toBe('09:15')
    expect(document.activeElement).toBe(input(drawer, 'Début'))
  })

  it('has no axe violation, no style attribute, no Bootstrap class', async () => {
    const { drawer } = mount('bar')
    button(drawer, '+ Ajouter un créneau').click()
    drawer.querySelector<HTMLButtonElement>('[aria-label="Modifier le créneau samedi 18:00–20:00"]')!.click()
    const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.violations).toEqual([])
    expect(drawer.querySelectorAll('[style]')).toHaveLength(0)
    for (const cls of ['btn', 'card', 'form-control', 'form-select']) expect(drawer.querySelector(`.${cls}`)).toBeNull()
    for (const f of drawer.querySelectorAll('.ds-field')) expect(f.querySelectorAll('.ds-field__error')).toHaveLength(1)
  })
})
