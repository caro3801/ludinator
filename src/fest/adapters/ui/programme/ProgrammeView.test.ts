import { afterEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './ProgrammeView'
import type { ProgrammeState, ProgrammeView } from './ProgrammeView'
import { fixtureEditionDays, fixtureFest } from '../../../application/programme/fixtureFest'

const before = new Date(2026, 6, 4, 8, 0)
const state = (over: Partial<ProgrammeState> = {}): ProgrammeState => ({
  view: fixtureFest, editionDays: fixtureEditionDays, filters: { days: new Set(), search: '' }, pending: [], now: before, ...over,
})

function mount(over: Partial<ProgrammeState> = {}) {
  const programme = document.createElement('fest-programme') as ProgrammeView
  const actions = { register: vi.fn(), cancel: vi.fn(), correct: vi.fn() }
  programme.actions = actions
  const main = document.createElement('main')
  main.append(programme)
  document.body.append(main)
  programme.setState(state(over))
  return { programme, actions }
}

const byLabel = (root: ParentNode, label: string) =>
  [...root.querySelectorAll<HTMLButtonElement>('button')].find(b => b.getAttribute('aria-label') === label)!
const byText = (root: ParentNode, text: string) =>
  [...root.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.trim() === text)!
const slotRow = (root: ParentNode, slotId: string) => root.querySelector<HTMLElement>(`li[data-slot-id="${slotId}"]`)!
const peopleOf = (root: ParentNode, slotId: string) => root.querySelector<HTMLDetailsElement>(`details[data-slot-id="${slotId}"]`)!
const personRows = (details: HTMLElement) =>
  [...details.querySelectorAll('li')].map(li => [...li.querySelectorAll('.ds-list__title, .ds-list__meta')].map(s => s.textContent))
const openRegister = (root: ParentNode) => {
  byLabel(root, 'Inscrire sur Tournoi samedi 15:00–17:00').click()
  return root.querySelector<HTMLInputElement>('form input')!
}

afterEach(() => document.body.replaceChildren())

describe('ProgrammeView', () => {
  it('shows each day as a named subsection', () => {
    const { programme } = mount()
    expect(programme.className).toBe('ds-sections ds-sections--nested')
    const days = [...programme.querySelectorAll(':scope > section.ds-section')]
    expect(days.map(d => document.getElementById(d.getAttribute('aria-labelledby')!)!.tagName)).toEqual(['H3', 'H3'])
    expect(programme.querySelector('h2')).toBeNull()
  })

  it('a day name with a space still names its subsection (an id cannot hold one)', () => {
    const { programme } = mount({
      editionDays: [],
      view: { ...fixtureFest, activities: fixtureFest.activities.map(a => ({ ...a, slots: a.slots.map(s => ({ ...s, day: 'jour 1' })) })) },
    })
    const section = programme.querySelector(':scope > section.ds-section')!
    expect(document.getElementById(section.getAttribute('aria-labelledby')!)!.textContent).toBe('Jour 1')
    expect(section.getAttribute('aria-labelledby')).toMatch(/^fest-day-\S+$/)
  })

  it('puts the fill and the warning under the title, only « Inscrire » beside it', () => {
    const { programme } = mount()
    const row = slotRow(programme, 'quiz-dim-14')
    expect([...row.querySelectorAll('.ds-list__item > .ds-list__statuses > ds-status')].map(s => s.textContent)).toEqual(['1 / 10', 'il manque 3'])
    expect([...row.children].map(c => c.className)).toEqual(['ds-list__item', 'ds-button ds-button--secondary'])
  })

  it('groups the slots by day, with hours, activity, location, fill and warning', () => {
    const { programme } = mount()
    expect([...programme.querySelectorAll('h3')].map(h => h.textContent)).toEqual(['Samedi 4 juillet', 'Dimanche 5 juillet'])
    const tournoi = slotRow(programme, 'tournoi-sam-15')
    expect(tournoi.querySelector('.ds-list__title')!.textContent).toBe('15:00–17:00 Tournoi')
    expect(tournoi.querySelector('.ds-list__meta')!.textContent).toBe('Grande tente')
    const fill = tournoi.querySelector('ds-status')!
    expect(fill.textContent).toBe('Complet, 2 en attente')
    expect(fill.getAttribute('tone')).toBe('warning')
    const quiz = slotRow(programme, 'quiz-dim-14')
    expect([...quiz.querySelectorAll('ds-status')].map(s => [s.textContent, s.getAttribute('tone')])).toEqual([
      ['1 / 10', null], ['il manque 3', 'warning'],
    ])
    expect(slotRow(programme, 'crepes-sam-10').querySelectorAll('.ds-list__meta')).toHaveLength(0)
  })

  it('« Inscrire » opens the « Nom » field under its slot only, focused', () => {
    const { programme } = mount()
    const input = openRegister(programme)
    expect(programme.querySelectorAll('form')).toHaveLength(1)
    expect(slotRow(programme, 'tournoi-sam-15').nextElementSibling!.contains(input)).toBe(true)
    expect(document.activeElement).toBe(input)
    expect(byText(programme, 'Fermer')).toBeTruthy()
    byText(programme, 'Fermer').click()
    expect(programme.querySelector('form')).toBeNull()
    expect(document.activeElement).toBe(byLabel(programme, 'Inscrire sur Tournoi samedi 15:00–17:00'))
  })

  it('« Valider » registers the name, empties the field and keeps the focus', () => {
    const { programme, actions } = mount()
    const input = openRegister(programme)
    input.value = 'Zoé'
    byText(programme, 'Valider').click()
    expect(actions.register).toHaveBeenCalledWith({ activityId: 'tournoi', slotId: 'tournoi-sam-15' }, 'Zoé')
    expect(input.value).toBe('')
    expect(document.activeElement).toBe(input)
  })

  it('an empty name says « Indique un nom. » and registers nothing', () => {
    const { programme, actions } = mount()
    openRegister(programme)
    byText(programme, 'Valider').click()
    expect(actions.register).not.toHaveBeenCalled()
    expect(programme.querySelector('form .ds-field__error')!.textContent).toBe('Indique un nom.')
  })

  it('asks before registering « lea » where « Léa » is registered', () => {
    const { programme, actions } = mount()
    const input = openRegister(programme)
    input.value = 'lea'
    byText(programme, 'Valider').click()
    expect(actions.register).not.toHaveBeenCalled()
    expect(programme.querySelector('form .ds-notice__body')!.textContent)
      .toBe("Léa est déjà inscrit·e sur ce créneau, l'inscrire quand même ?")
    byText(programme, 'Inscrire quand même').click()
    expect(actions.register).toHaveBeenCalledWith({ activityId: 'tournoi', slotId: 'tournoi-sam-15' }, 'lea')
  })

  it('lists the people in a disclosure, with their state and actions', () => {
    const { programme, actions } = mount()
    const details = peopleOf(programme, 'tournoi-sam-15')
    expect(details.classList.contains('ds-disclosure')).toBe(true)
    expect(details.open).toBe(false)
    expect(details.querySelector('summary')!.textContent).toBe('2 inscrit·es, 2 en attente')
    expect(personRows(details)).toEqual([
      ['Léa', 'inscrit·e'], ['Tom', 'inscrit·e'], ['Inès', 'en attente (1re)'], ['Noé', 'en attente (2e)'],
    ])
    expect(peopleOf(programme, 'crepes-sam-10').querySelector('summary')!.textContent).toBe('1 inscrit·e')
    expect(peopleOf(programme, 'tournoi-dim-15')).toBeNull()
    byLabel(programme, 'Désinscrire Léa').click()
    expect(actions.cancel).toHaveBeenCalledWith({ activityId: 'tournoi', slotId: 'tournoi-sam-15' }, 'r-lea')
  })

  it('« Corriger » opens the name prefilled and saves a changed name', () => {
    const { programme, actions } = mount()
    byLabel(programme, 'Corriger Tom').click()
    const input = programme.querySelector<HTMLInputElement>('form input')!
    expect(input.value).toBe('Tom')
    expect(document.activeElement).toBe(input)
    input.value = 'Thomas'
    byText(programme, 'Enregistrer').click()
    expect(actions.correct).toHaveBeenCalledWith({ activityId: 'tournoi', slotId: 'tournoi-sam-15' }, 'r-tom', 'Thomas')
    expect(programme.querySelector('form')).toBeNull()
    expect(document.activeElement).toBe(byLabel(programme, 'Corriger Tom'))
  })

  it('an unchanged correction sends nothing', () => {
    const { programme, actions } = mount()
    byLabel(programme, 'Corriger Tom').click()
    byText(programme, 'Enregistrer').click()
    expect(actions.correct).not.toHaveBeenCalled()
    expect(programme.querySelector('form')).toBeNull()
  })

  it('searching « ines » keeps the slot Tournoi samedi, open on Inès', () => {
    const { programme } = mount({ filters: { days: new Set(), search: 'ines' } })
    expect([...programme.querySelectorAll('li[data-slot-id]')].map(li => li.getAttribute('data-slot-id'))).toEqual(['tournoi-sam-15'])
    const details = peopleOf(programme, 'tournoi-sam-15')
    expect(details.open).toBe(true)
    expect(personRows(details)).toEqual([['Inès', 'en attente (1re)']])
  })

  it('says the place and « Terminé » on one line', () => {
    const { programme } = mount({ now: new Date(2026, 6, 6, 8, 0) })
    const metas = slotRow(programme, 'tournoi-sam-15').querySelectorAll('.ds-list__item > .ds-list__meta')
    expect([...metas].map(m => [...m.children].map(c => c.textContent))).toEqual([['Grande tente', 'Terminé']])
  })

  it('a past slot says « Terminé » and can still be registered to', () => {
    const { programme } = mount({ now: new Date(2026, 6, 4, 12, 0) })
    const crepes = slotRow(programme, 'crepes-sam-10')
    const item = crepes.querySelector('.ds-list__item')!
    expect(item.classList.contains('ds-list__item--past')).toBe(true)
    expect(item.getAttribute('aria-label')).toBe('10:00–11:00 Atelier crêpes (passé)')
    expect(crepes.textContent).toContain('Terminé')
    const register = byLabel(programme, 'Inscrire sur Atelier crêpes samedi 10:00–11:00')
    expect(register.hasAttribute('aria-disabled')).toBe(false)
    register.click()
    expect(programme.querySelector('form')).not.toBeNull()
  })

  it('shows the registrations not sent yet as « à envoyer »', () => {
    const { programme } = mount({ pending: [{ registrationId: 'p1', activityId: 'tournoi', slotId: 'tournoi-dim-15', personName: 'Jade' }] })
    const details = peopleOf(programme, 'tournoi-dim-15')
    expect(details.querySelector('summary')!.textContent).toBe('0 inscrit·e, 1 à envoyer')
    expect(personRows(details)).toEqual([['Jade', 'à envoyer']])
    expect(details.querySelectorAll('button')).toHaveLength(0)
  })

  it('a search for a name not sent yet shows its slot with the « à envoyer » row', () => {
    const { programme } = mount({
      filters: { days: new Set(), search: 'jade' },
      pending: [{ registrationId: 'p1', activityId: 'tournoi', slotId: 'tournoi-dim-15', personName: 'Jade' }],
    })
    expect(programme.textContent).not.toContain('Aucun créneau ne correspond')
    const details = programme.querySelector<HTMLDetailsElement>('details[data-slot-id="tournoi-dim-15"]')!
    expect(personRows(details)).toEqual([['Jade', 'à envoyer']])
  })

  it('counts a pending name as a homonym', () => {
    const { programme, actions } = mount({ pending: [{ registrationId: 'p1', activityId: 'tournoi', slotId: 'tournoi-sam-15', personName: 'Jade' }] })
    const input = openRegister(programme)
    input.value = 'JADE'
    byText(programme, 'Valider').click()
    expect(actions.register).not.toHaveBeenCalled()
    expect(programme.querySelector('form .ds-notice__body')!.textContent).toContain('Jade est déjà inscrit·e')
  })

  it('keeps the focus, the open field and what is typed across a new state', () => {
    const { programme } = mount()
    const input = openRegister(programme)
    input.value = 'Ma'
    programme.setState(state())
    expect(programme.querySelector('form input')).toBe(input)
    expect(input.value).toBe('Ma')
    expect(document.activeElement).toBe(input)
    byLabel(programme, 'Désinscrire Tom').focus()
    programme.setState(state())
    expect(document.activeElement).toBe(byLabel(programme, 'Désinscrire Tom'))
    expect((document.activeElement as HTMLElement).dataset.key).toBe('cancel:r-tom')
  })

  describe('changes not sent yet', () => {
    const withoutNoe = {
      ...fixtureFest,
      activities: fixtureFest.activities.map(a => a.id !== 'tournoi' ? a : {
        ...a,
        slots: a.slots.map(s => s.id !== 'tournoi-sam-15' ? s : { ...s, waitlistCount: 1, registrations: s.registrations.filter(r => r.id !== 'r-noe') }),
      }),
    }

    it('a cancellation keeps the person, marked « désinscription à envoyer », with inactive buttons', () => {
      const { programme, actions } = mount({ changes: [{ kind: 'cancel', registrationId: 'r-noe' }] })
      const details = peopleOf(programme, 'tournoi-sam-15')
      expect(details.querySelector('summary')!.textContent).toBe('2 inscrit·es, 2 en attente, 1 à envoyer')
      expect(personRows(details)).toContainEqual(['Noé', 'en attente (2e)', 'désinscription à envoyer'])
      for (const label of ['Corriger Noé', 'Désinscrire Noé']) {
        const b = byLabel(programme, label)
        expect(b.getAttribute('aria-disabled')).toBe('true')
        expect(b.disabled).toBe(false) // stays focusable
        b.click()
      }
      expect(actions.cancel).not.toHaveBeenCalled()
      expect(programme.querySelector('form')).toBeNull()
      expect(byLabel(programme, 'Désinscrire Léa').hasAttribute('aria-disabled')).toBe(false)
    })

    it('a correction shows the new name, marked « à envoyer », with inactive buttons', () => {
      const { programme, actions } = mount({ changes: [{ kind: 'update', registrationId: 'r-tom', personName: 'Marius' }] })
      const details = peopleOf(programme, 'tournoi-sam-15')
      expect(personRows(details)).toContainEqual(['Marius', 'inscrit·e', 'à envoyer'])
      expect(details.textContent).not.toContain('Tom')
      byLabel(programme, 'Corriger Marius').click()
      byLabel(programme, 'Désinscrire Marius').click()
      expect(byLabel(programme, 'Corriger Marius').getAttribute('aria-disabled')).toBe('true')
      expect(actions.cancel).not.toHaveBeenCalled()
      expect(programme.querySelector('form')).toBeNull()
    })

    it('the homonym check compares with the names shown: a correction not sent yet counts by its new name', () => {
      const { programme, actions } = mount({ changes: [{ kind: 'update', registrationId: 'r-tom', personName: 'Marius' }] })
      const input = openRegister(programme)
      input.value = 'marius'
      byText(programme, 'Valider').click()
      expect(actions.register).not.toHaveBeenCalled()
      expect(programme.querySelector('form .ds-notice__body')!.textContent).toContain('Marius est déjà inscrit·e')
      byText(programme, 'Fermer').click()
      const again = openRegister(programme)
      again.value = 'Tom' // no longer shown: not a homonym
      byText(programme, 'Valider').click()
      expect(actions.register).toHaveBeenCalledWith({ activityId: 'tournoi', slotId: 'tournoi-sam-15' }, 'Tom')
    })

    it('« N à envoyer » counts the whole slot, not only the people matching the search', () => {
      const { programme } = mount({
        filters: { days: new Set(), search: 'marius' },
        pending: [{ registrationId: 'p1', activityId: 'tournoi', slotId: 'tournoi-sam-15', personName: 'Jade' }],
        changes: [{ kind: 'cancel', registrationId: 'r-noe' }, { kind: 'update', registrationId: 'r-tom', personName: 'Marius' }],
      })
      const details = peopleOf(programme, 'tournoi-sam-15')
      expect(personRows(details)).toEqual([['Marius', 'inscrit·e', 'à envoyer']])
      expect(details.querySelector('summary')!.textContent).toBe('2 inscrit·es, 2 en attente, 3 à envoyer')
    })

    it('a search finds the corrected name', () => {
      const { programme } = mount({
        filters: { days: new Set(), search: 'marius' },
        changes: [{ kind: 'update', registrationId: 'r-tom', personName: 'Marius' }],
      })
      expect(personRows(peopleOf(programme, 'tournoi-sam-15'))).toEqual([['Marius', 'inscrit·e', 'à envoyer']])
    })

    it('the focus stays on « Désinscrire » while the cancellation waits, then goes to the people summary', () => {
      const { programme } = mount()
      const cancel = byLabel(programme, 'Désinscrire Noé')
      cancel.focus()
      cancel.click()
      programme.setState(state({ changes: [{ kind: 'cancel', registrationId: 'r-noe' }] }))
      expect((document.activeElement as HTMLElement).dataset.key).toBe('cancel:r-noe')
      programme.setState(state({ changes: [{ kind: 'cancel', registrationId: 'r-noe' }] }))
      programme.setState(state({ view: withoutNoe }))
      expect((document.activeElement as HTMLElement).dataset.key).toBe('people:tournoi-sam-15')
    })

    it('has no axe violation with marked rows', async () => {
      const { programme } = mount({
        filters: { days: new Set(), search: 'tournoi' },
        changes: [{ kind: 'cancel', registrationId: 'r-noe' }, { kind: 'update', registrationId: 'r-tom', personName: 'Marius' }],
      })
      expect((await axe.run(programme.parentElement!, { rules: { 'color-contrast': { enabled: false } } })).violations).toEqual([])
    }, 20_000)
  })

  it('keeps a disclosure opened by the person across a new state', () => {
    const { programme } = mount()
    const details = peopleOf(programme, 'tournoi-sam-15')
    details.open = true
    details.dispatchEvent(new Event('toggle'))
    programme.setState(state())
    expect(peopleOf(programme, 'tournoi-sam-15').open).toBe(true)
  })

  it('a disclosure opened then closed before the next state stays closed', () => {
    const { programme } = mount()
    const details = peopleOf(programme, 'tournoi-sam-15')
    details.open = true
    details.dispatchEvent(new Event('toggle'))
    details.open = false
    details.dispatchEvent(new Event('toggle'))
    programme.setState(state())
    expect(peopleOf(programme, 'tournoi-sam-15').open).toBe(false)
  })

  it('says when there is nothing to show', () => {
    const { programme } = mount({ view: { activities: [], entries: [] } })
    expect(programme.textContent).toContain("Aucune activité pour l'instant.")
    programme.setState(state({ filters: { days: new Set(), search: 'zzz' } }))
    expect(programme.querySelector('p')!.textContent).toBe('Aucun créneau ne correspond à ta recherche.')
    expect(byText(programme, 'Effacer la recherche').dataset.key).toBe('clear-filters')
  })

  it('has no style attribute and no axe violation, field and people open', async () => {
    const { programme } = mount({ filters: { days: new Set(), search: 'tournoi' } })
    openRegister(programme)
    expect(document.querySelectorAll('[style]')).toHaveLength(0)
    const results = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(results.violations).toEqual([])
  }, 20_000) // axe over a whole screen can exceed the 5 s default under load

  describe('admin configuration', () => {
    const openButton = (root: ParentNode, slotId: string) => slotRow(root, slotId).querySelector<HTMLButtonElement>('button.ds-list__item--open')!

    it('staff get a static row: no button but « Inscrire », no chevron', () => {
      const { programme } = mount()
      expect(programme.querySelector('button.ds-list__item, .ds-list__item--open')).toBeNull()
      expect([...slotRow(programme, 'tournoi-sam-15').querySelectorAll('button')].map(b => b.textContent)).toEqual(['Inscrire'])
    })

    it('an admin opens the activity from its slot; the row says what it shows', () => {
      const { programme } = mount({ admin: true })
      const opened = vi.fn()
      programme.addEventListener('open-activity', e => opened((e as CustomEvent).detail))
      const row = openButton(programme, 'tournoi-sam-15')
      expect(row.hasAttribute('aria-label')).toBe(false)
      expect(row.textContent).toMatch(/^Modifier Tournoi, 15:00–17:00 Tournoi/)
      expect(row.querySelector('.ds-visually-hidden')!.textContent).toBe('Modifier Tournoi, ')
      expect([row.type, row.dataset.key, row.dataset.activityId]).toEqual(['button', 'activity-slot:tournoi-sam-15', 'tournoi'])
      row.click()
      expect(opened).toHaveBeenCalledWith({ activityId: 'tournoi', key: 'activity-slot:tournoi-sam-15' })
    })

    it('no longer lists the activities above the programme', () => {
      const { programme } = mount({ admin: true })
      expect(byText(programme, 'Modifier')).toBeUndefined()
      expect(programme.querySelector('[data-key="new-activity"]')).toBeNull()
    })

    it('a past slot is a plain button that says « Terminé », without role nor aria-label', () => {
      const { programme } = mount({ admin: true, now: new Date(2026, 6, 4, 12, 0) })
      const row = openButton(programme, 'crepes-sam-10')
      expect(row.classList.contains('ds-list__item--past')).toBe(true)
      expect(row.querySelector('.ds-list__meta')!.textContent).toMatch(/Terminé$/)
      expect(row.hasAttribute('role')).toBe(false)
      expect(row.hasAttribute('aria-label')).toBe(false)
    })

    it('byActivity gives the first row that opens the activity', () => {
      const { programme } = mount({ admin: true })
      expect(programme.byActivity('tournoi')).toBe(openButton(programme, 'tournoi-sam-15'))
      expect(programme.byActivity('nope')).toBeNull()
    })

    it('keeps the focus on the slot that opens across a new state', () => {
      const { programme } = mount({ admin: true })
      openButton(programme, 'tournoi-dim-15').focus()
      programme.setState(state({ admin: true }))
      expect(document.activeElement).toBe(openButton(programme, 'tournoi-dim-15'))
    })

    describe('activities without slot', () => {
      const slotless = { ...fixtureFest, activities: [...fixtureFest.activities, { id: 'concert', name: 'Concert', location: null, slots: [] }] }
      const titles = (root: ParentNode) => [...root.querySelectorAll('h3')].map(h => h.textContent)
      const concertRow = (root: ParentNode) => root.querySelector<HTMLButtonElement>('button.ds-list__item--open[data-activity-id="concert"]')!

      it('an admin finds them in a last subsection « Sans créneau », each row opening its activity', () => {
        const { programme } = mount({ admin: true, view: slotless })
        const opened = vi.fn()
        programme.addEventListener('open-activity', e => opened((e as CustomEvent).detail))
        const last = programme.querySelector(':scope > section.ds-section:last-child')!
        expect(titles(programme)).toEqual(['Samedi 4 juillet', 'Dimanche 5 juillet', 'Sans créneau'])
        expect(document.getElementById(last.getAttribute('aria-labelledby')!)!.textContent).toBe('Sans créneau')
        const row = last.querySelector<HTMLButtonElement>('ul.ds-list > li > button.ds-list__item--open')!
        expect(row.querySelector('.ds-visually-hidden')!.textContent).toBe('Modifier Concert, ')
        expect(row.querySelector('.ds-list__title')!.textContent).toBe('Concert')
        expect([...row.querySelectorAll('.ds-list__meta')].map(m => m.textContent)).toEqual(['Aucun créneau'])
        row.click()
        expect(opened).toHaveBeenCalledWith({ activityId: 'concert', key: 'activity:concert' })
      })

      it('shows the location, as a slot does', () => {
        const activities = slotless.activities.map(a => a.id === 'concert' ? { ...a, location: 'Scène' } : a)
        const { programme } = mount({ admin: true, view: { ...slotless, activities } })
        expect([...concertRow(programme).querySelectorAll('.ds-list__meta')].map(m => m.textContent)).toEqual(['Scène Aucun créneau'])
      })

      it('no subsection when every activity has a slot, and never for staff', () => {
        expect(titles(mount({ admin: true }).programme)).not.toContain('Sans créneau')
        const staff = mount({ view: slotless }).programme
        expect(titles(staff)).not.toContain('Sans créneau')
        expect(staff.textContent).not.toContain('Concert')
      })

      it('a day filter keeps them', () => {
        const { programme } = mount({ admin: true, view: slotless, filters: { days: new Set(['samedi']), search: '' } })
        expect(titles(programme)).toEqual(['Samedi 4 juillet', 'Sans créneau'])
      })

      it('a search that finds only an activity without slot shows it to an admin, and says nothing was found to staff', () => {
        const filters = { days: new Set<string>(), search: 'conc' }
        const admin = mount({ admin: true, view: slotless, filters }).programme
        expect(titles(admin)).toEqual(['Sans créneau'])
        expect(admin.textContent).not.toContain('Aucun créneau ne correspond')
        expect(mount({ view: slotless, filters }).programme.querySelector('p')!.textContent).toBe('Aucun créneau ne correspond à ta recherche.')
      })

      it('keeps the focus on its row across a new state', () => {
        const { programme } = mount({ admin: true, view: slotless })
        concertRow(programme).focus()
        programme.setState(state({ admin: true, view: slotless }))
        expect(document.activeElement).toBe(concertRow(programme))
      })

      const concertWithSlot = {
        ...slotless,
        activities: slotless.activities.map(a => a.id === 'concert'
          ? { ...a, slots: [{ ...fixtureFest.activities.find(f => f.id === 'quiz')!.slots[0], id: 'concert-dim', registrations: [] }] }
          : a),
      }

      it('its focused row gaining a first slot: the focus goes to that slot', () => {
        const { programme } = mount({ admin: true, view: slotless })
        concertRow(programme).focus()
        programme.setState(state({ admin: true, view: concertWithSlot }))
        expect((document.activeElement as HTMLElement).dataset.key).toBe('activity-slot:concert-dim')
      })

      it('a focused slot, the last of its activity, removed: the focus goes to the « Sans créneau » row', () => {
        const { programme } = mount({ admin: true, view: concertWithSlot })
        openButton(programme, 'concert-dim').focus()
        programme.setState(state({ admin: true, view: slotless }))
        expect((document.activeElement as HTMLElement).dataset.key).toBe('activity:concert')
      })
    })

    it('has no axe violation with the rows that open', async () => {
      const view = { ...fixtureFest, activities: [...fixtureFest.activities, { id: 'concert', name: 'Concert', location: null, slots: [] }] }
      const { programme } = mount({ admin: true, view })
      expect((await axe.run(programme.parentElement!)).violations).toEqual([])
    }, 20_000) // axe over a whole screen can exceed the 5 s default under load
  })
})
