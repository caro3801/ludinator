import { afterEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './FestScreen'
import type { FestScreen } from './FestScreen'
import type { FestViewStore } from '../../ports/FestViewStore'
import type { FestSection } from '../../domain/festSection'
import { fixtureFest, fixtureEditionDays } from '../../application/programme/fixtureFest'
import type { FestView, RegistrationView } from '../../application/programme/FestView'

class MemoryStore implements FestViewStore {
  constructor(public section: FestSection = 'programme') {}
  load(): FestSection { return this.section }
  save = vi.fn((section: FestSection) => { this.section = section })
}

function mount(store: FestViewStore = new MemoryStore()): FestScreen {
  const screen = document.createElement('fest-screen') as FestScreen
  screen.viewStore = store
  screen.toast = vi.fn()
  screen.send = vi.fn().mockResolvedValue({})
  screen.user = { id: 'u-lea', name: 'Léa Martin', role: 'staff' }
  screen.editionDays = fixtureEditionDays
  screen.view = fixtureFest
  const main = document.createElement('main')
  main.className = 'ds-page'
  main.append(screen)
  document.body.append(main)
  return screen
}

const choose = (screen: FestScreen, label: string) =>
  [...screen.querySelectorAll('ds-segmented button')].find(b => b.textContent?.trim() === label)!.dispatchEvent(new MouseEvent('click', { bubbles: true }))

afterEach(() => document.body.replaceChildren())

const byLabel = (root: ParentNode, label: string) =>
  [...root.querySelectorAll<HTMLButtonElement>('button')].find(b => b.getAttribute('aria-label') === label)!
const byText = (root: ParentNode, text: string) =>
  [...root.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.trim() === text)
const sendMock = (screen: FestScreen) => screen.send as ReturnType<typeof vi.fn>
const toastMock = (screen: FestScreen) => screen.toast as ReturnType<typeof vi.fn>
const flush = () => new Promise(resolve => setTimeout(resolve, 0))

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

describe('FestScreen', () => {
  it('has a visually hidden h1 « Fest » and a « Fest » segmented control with the three sections', () => {
    const screen = mount()
    const h1 = screen.querySelector('h1')!
    expect(h1.textContent).toBe('Fest')
    expect(h1.classList.contains('ds-visually-hidden')).toBe(true)
    const seg = screen.querySelector('ds-segmented')!
    expect(seg.getAttribute('label')).toBe('Fest')
    expect([...seg.querySelectorAll('button')].map(b => [b.value, b.textContent?.trim()])).toEqual([
      ['programme', 'Programme'], ['entries', 'Entrées'], ['attendance', 'Fréquentation'],
    ])
  })

  it('opens on « Programme » and shows only the chosen pane', () => {
    const screen = mount()
    expect(screen.programmePane.hidden).toBe(false)
    expect(screen.entriesPane.hidden).toBe(true)
    expect(screen.attendancePane.hidden).toBe(true)
    choose(screen, 'Entrées')
    expect(screen.programmePane.hidden).toBe(true)
    expect(screen.entriesPane.hidden).toBe(false)
    expect(screen.attendancePane.hidden).toBe(true)
  })

  it('saves the chosen section and a new screen opens on it', () => {
    const store = new MemoryStore()
    choose(mount(store), 'Entrées')
    expect(store.save).toHaveBeenCalledWith('entries')
    document.body.replaceChildren()
    const again = mount(store)
    expect(again.querySelector('ds-segmented')!.getAttribute('value')).toBe('entries')
    expect(again.entriesPane.hidden).toBe(false)
    expect(again.programmePane.hidden).toBe(true)
  })

  it('emits section-change with the section', () => {
    const screen = mount()
    const handler = vi.fn()
    screen.addEventListener('section-change', e => handler((e as CustomEvent).detail))
    choose(screen, 'Fréquentation')
    expect(handler).toHaveBeenCalledWith({ section: 'attendance' })
  })

  it('renders no style attribute and has no axe violation', async () => {
    const screen = mount()
    byLabel(screen, 'Inscrire sur Tournoi samedi 15:00–17:00').click()
    expect(screen.querySelectorAll('[style]')).toHaveLength(0)
    const results = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(results.violations).toEqual([])
  })
})

describe('FestScreen › Programme', () => {
  it('shows the day chips, the search and the programme in the Programme pane', () => {
    const screen = mount()
    expect(screen.programmePane.querySelector('programme-filters-bar')).not.toBeNull()
    expect(screen.programmePane.querySelector('fest-programme li[data-slot-id="tournoi-sam-15"]')).not.toBeNull()
  })

  it('« Valider » sends RegisterToActivity with the four fields', () => {
    const screen = mount()
    byLabel(screen, 'Inscrire sur Tournoi samedi 15:00–17:00').click()
    const input = screen.querySelector<HTMLInputElement>('fest-programme form input')!
    input.value = 'Jade'
    byText(screen, 'Valider')!.click()
    expect(screen.send).toHaveBeenCalledTimes(1)
    const [action, payload] = sendMock(screen).mock.calls[0]
    expect(action).toBe('RegisterToActivity')
    expect(payload).toEqual({ activityId: 'tournoi', slotId: 'tournoi-sam-15', registrationId: expect.any(String), personName: 'Jade' })
    expect(payload.registrationId).not.toBe('')
    expect(input.value).toBe('')
    expect(document.activeElement).toBe(input)
  })

  it('a homonym waits for « Inscrire quand même »', () => {
    const screen = mount()
    byLabel(screen, 'Inscrire sur Tournoi samedi 15:00–17:00').click()
    screen.querySelector<HTMLInputElement>('fest-programme form input')!.value = 'lea'
    byText(screen, 'Valider')!.click()
    expect(screen.send).not.toHaveBeenCalled()
    expect(screen.textContent).toContain("Léa est déjà inscrit·e sur ce créneau, l'inscrire quand même ?")
    byText(screen, 'Inscrire quand même')!.click()
    expect(sendMock(screen).mock.calls[0][1]).toMatchObject({ personName: 'lea', slotId: 'tournoi-sam-15' })
  })

  it('« Désinscrire » sends CancelRegistration, then « Annuler » registers the same name with a new id', () => {
    const screen = mount()
    byLabel(screen, 'Désinscrire Léa').click()
    expect(screen.send).toHaveBeenCalledWith('CancelRegistration', { activityId: 'tournoi', slotId: 'tournoi-sam-15', registrationId: 'r-lea' })
    expect(screen.toast).toHaveBeenCalledTimes(1)
    const toast = toastMock(screen).mock.calls[0][0]
    expect(toast).toMatchObject({ message: 'Léa désinscrit·e', actionLabel: 'Annuler' })
    toast.onAction()
    const [action, payload] = sendMock(screen).mock.calls[1]
    expect(action).toBe('RegisterToActivity')
    expect(payload).toMatchObject({ activityId: 'tournoi', slotId: 'tournoi-sam-15', personName: 'Léa' })
    expect(payload.registrationId).not.toBe('r-lea')
    expect(payload.registrationId).not.toBe('')
  })

  it('« Désinscrire » an erased name offers no « Annuler » (no name to register again)', () => {
    const screen = mount()
    screen.view = withRegistration({ id: 'r-x', personName: null })
    byLabel(screen, 'Désinscrire Nom effacé').click()
    expect(toastMock(screen).mock.calls[0][0]).toEqual({ message: 'Inscription retirée' })
  })

  it('« Corriger » sends UpdateRegistration', () => {
    const screen = mount()
    byLabel(screen, 'Corriger Tom').click()
    screen.querySelector<HTMLInputElement>('fest-programme form input')!.value = 'Thomas'
    byText(screen, 'Enregistrer')!.click()
    expect(screen.send).toHaveBeenCalledWith('UpdateRegistration', { activityId: 'tournoi', slotId: 'tournoi-sam-15', registrationId: 'r-tom', personName: 'Thomas' })
  })

  it('a refused cancellation or correction says why', async () => {
    const screen = mount()
    screen.send = vi.fn().mockRejectedValue(new Error('Registration not found'))
    byLabel(screen, 'Corriger Tom').click()
    screen.querySelector<HTMLInputElement>('fest-programme form input')!.value = 'Thomas'
    byText(screen, 'Enregistrer')!.click()
    await flush()
    expect(screen.toast).toHaveBeenCalledWith({ message: "Cet élément n'existe plus." })
  })

  it('offline: a queued registration shows « à envoyer », then one toast when it lands on the waitlist', () => {
    const screen = mount()
    screen.queue = [{ module: 'fest', action: 'RegisterToActivity',
      payload: { activityId: 'tournoi', slotId: 'tournoi-sam-15', registrationId: 'r-q', personName: 'Léa' } }]
    const details = screen.querySelector<HTMLDetailsElement>('details[data-slot-id="tournoi-sam-15"]')!
    expect(details.querySelector('summary')!.textContent).toBe('2 inscrit·es · 2 en attente · 1 à envoyer')
    expect(details.textContent).toContain('à envoyer')
    screen.queue = []
    const waitlisted = withRegistration({ id: 'r-q', personName: null, waitlisted: true, rank: 1 })
    screen.view = waitlisted
    expect(screen.toast).toHaveBeenCalledTimes(1)
    expect(screen.toast).toHaveBeenCalledWith({ message: "Léa est en liste d'attente (1re) pour Tournoi 15:00" })
    screen.view = waitlisted
    expect(screen.toast).toHaveBeenCalledTimes(1)
    expect(screen.querySelector('details[data-slot-id="tournoi-sam-15"]')!.textContent).not.toContain('à envoyer')
  })

  it('a registration sent here and acknowledged stays « à envoyer » until the state has it', async () => {
    const screen = mount()
    byLabel(screen, 'Inscrire sur Tournoi dimanche 15:00–17:00').click()
    screen.querySelector<HTMLInputElement>('fest-programme form input')!.value = 'Jade'
    byText(screen, 'Valider')!.click()
    await flush()
    const details = screen.querySelector<HTMLDetailsElement>('details[data-slot-id="tournoi-dim-15"]')!
    expect(details.open).toBe(true)
    expect(details.textContent).toContain('Jade')
    expect(details.textContent).toContain('à envoyer')
  })

  it('a refused queued registration disappears with the refusal message', () => {
    const screen = mount()
    const payload = { activityId: 'tournoi', slotId: 'tournoi-dim-15', registrationId: 'r-q', personName: 'Jade' }
    screen.queue = [{ module: 'fest', action: 'RegisterToActivity', payload }]
    screen.queue = []
    screen.registrationRefused({ error: 'Slot not found: tournoi-dim-15', payload })
    expect(screen.querySelector('details[data-slot-id="tournoi-dim-15"]')).toBeNull()
    expect(screen.toast).toHaveBeenCalledWith({ message: "Cet élément n'existe plus." })
    screen.registrationRefused({ error: 'forbidden', payload })
    expect(screen.toast).toHaveBeenCalledTimes(1)
  })

  it('searching « ines » keeps only Tournoi samedi, open on Inès', () => {
    const screen = mount()
    const input = screen.querySelector<HTMLInputElement>('programme-filters-bar input')!
    input.value = 'ines'
    input.dispatchEvent(new Event('input'))
    expect([...screen.querySelectorAll('li[data-slot-id]')].map(li => li.getAttribute('data-slot-id'))).toEqual(['tournoi-sam-15'])
    const details = screen.querySelector<HTMLDetailsElement>('details[data-slot-id="tournoi-sam-15"]')!
    expect(details.open).toBe(true)
    expect(details.querySelector('ul')!.textContent).toBe('Inèsen attente (1re)CorrigerDésinscrire')
  })

  it('filters by day chip', () => {
    const screen = mount()
    screen.querySelector<HTMLButtonElement>('programme-filters-bar button[data-day="dimanche"]')!.click()
    expect([...screen.querySelectorAll('li[data-slot-id]')].map(li => li.getAttribute('data-slot-id'))).toEqual(['quiz-dim-14', 'tournoi-dim-15'])
  })

  it('a past slot says « Terminé » and « Inscrire » stays active', () => {
    const screen = mount()
    screen.now = () => new Date(2026, 6, 4, 12, 0)
    screen.view = fixtureFest
    expect(screen.querySelector('li[data-slot-id="crepes-sam-10"]')!.textContent).toContain('Terminé')
    expect(byLabel(screen, 'Inscrire sur Atelier crêpes samedi 10:00–11:00').hasAttribute('aria-disabled')).toBe(false)
  })

  it('staff see no « Nouvelle activité » nor « Modifier »', () => {
    const screen = mount()
    expect(byText(screen, 'Nouvelle activité')).toBeUndefined()
    expect(byText(screen, 'Modifier')).toBeUndefined()
  })

  it('keeps the focus on the same key after a new state', () => {
    const screen = mount()
    byLabel(screen, 'Inscrire sur Quiz dimanche 14:00–15:00').focus()
    screen.view = { ...fixtureFest }
    expect(document.activeElement).toBe(byLabel(screen, 'Inscrire sur Quiz dimanche 14:00–15:00'))
    expect((document.activeElement as HTMLElement).dataset.key).toBe('register:quiz-dim-14')
  })
})
