import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './FestScreen'
import '../../../design-system/components/DsToaster'
import type { FestScreen } from './FestScreen'
import type { FestViewStore } from '../../ports/FestViewStore'
import type { FestSection } from '../../domain/festSection'
import { fixtureFest, fixtureEditionDays } from '../../application/programme/fixtureFest'
import type { FestView, RegistrationView } from '../../application/programme/FestView'

beforeAll(() => {
  // jsdom has no modal dialog: same minimal stand-in as DsDrawer.test.ts.
  const proto = HTMLDialogElement.prototype
  if (!proto.showModal) proto.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  if (!proto.close) {
    proto.close = function (this: HTMLDialogElement) {
      if (!this.hasAttribute('open')) return
      this.removeAttribute('open')
      queueMicrotask(() => this.dispatchEvent(new Event('close')))
    }
  }
})

class MemoryStore implements FestViewStore {
  constructor(public section: FestSection = 'programme') {}
  load(): FestSection { return this.section }
  save = vi.fn((section: FestSection) => { this.section = section })
}

function mount(store: FestViewStore = new MemoryStore(), role: 'admin' | 'staff' = 'staff'): FestScreen {
  const screen = document.createElement('fest-screen') as FestScreen
  screen.viewStore = store
  screen.toast = vi.fn()
  screen.send = vi.fn().mockResolvedValue({})
  screen.now = () => new Date(2026, 6, 3, 9, 0) // the day before the fixture's festival: no slot is past
  screen.user = { id: 'u-lea', name: 'Léa Martin', role }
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
/** The first row of the programme that opens this activity. */
const activityRow = (root: ParentNode, activityId: string) =>
  root.querySelector<HTMLButtonElement>(`fest-programme button.ds-list__item--open[data-activity-id="${activityId}"]`)!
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
  it('stacks its content with the design-system gap', () => {
    const screen = mount()
    const bar = screen.querySelector('programme-filters-bar')!
    for (const e of [screen, bar.parentElement!]) expect(e.className).toBe('ds-stack')
    expect(bar.nextElementSibling!.localName).toBe('fest-programme')
  })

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

  it('no longer emits section-change (nothing listens to it)', () => {
    const screen = mount()
    const handler = vi.fn()
    screen.addEventListener('section-change', handler)
    choose(screen, 'Fréquentation')
    expect(handler).not.toHaveBeenCalled()
    expect(screen.attendancePane.hidden).toBe(false)
  })

  it('holds the entry counter in « Entrées », fed with the projected entries', () => {
    const screen = mount()
    const counter = screen.entriesPane.querySelector('entry-counter')!
    expect(counter).toBe(screen.entryCounter)
    screen.view = { ...fixtureFest, entries: [{ id: 'e-1', adults: 2, children: 1, recordedAt: new Date(2026, 6, 4, 14, 32).getTime() }] }
    expect(counter.querySelector('.ds-figures__value')?.textContent).toBe('3')
    expect(counter.querySelector('ul.ds-list .ds-list__title')?.textContent).toBe('14:32 2 adultes, 1 enfant')
  })

  it('sends and toasts the counter\'s commands through the screen', () => {
    const screen = mount()
    choose(screen, 'Entrées')
    const validate = [...screen.entriesPane.querySelectorAll('button')].find(b => b.textContent?.startsWith("Valider l'entrée"))!
    validate.click()
    expect(sendMock(screen)).toHaveBeenCalledWith('RecordEntry', expect.objectContaining({ adults: 1, children: 0 }))
    expect(toastMock(screen)).toHaveBeenCalledWith(expect.objectContaining({ message: 'Entrée enregistrée : 1 pers.' }))
  })

  it('renders the counter again when the queue is read again', () => {
    const screen = mount()
    let queue: Array<{ id: string; module: string; action: string; payload: unknown; timestamp: number }> = []
    screen.entryCounter.pendingCommands = () => queue
    queue = [{ id: 'c1', module: 'fest', action: 'RecordEntry', timestamp: 0, payload: { entryId: 'q1', adults: 4, children: 0, recordedAt: 1 } }]
    screen.queue = queue
    expect(screen.entryCounter.querySelector('.ds-figures__value')?.textContent).toBe('4')
  })

  it('holds the attendance view in « Fréquentation », fed with the view and the festival days', () => {
    const screen = mount()
    const attendance = screen.attendancePane.querySelector('attendance-view')!
    expect(attendance).toBe(screen.attendance)
    const entries = [{ id: 'e-1', adults: 2, children: 1, recordedAt: new Date(2026, 6, 4, 14, 32).getTime() }]
    screen.view = { ...fixtureFest, entries }
    expect(screen.attendance.view.entries).toEqual(entries)
    expect(screen.attendance.editionDays).toEqual(fixtureEditionDays)
    screen.editionDays = ['2026-07-05']
    expect(screen.attendance.editionDays).toEqual(['2026-07-05'])
    expect(attendance.querySelector('caption')?.textContent).toBe('Entrées par heure, Samedi 4 juillet')
  })

  it('gives the attendance view today as the local date of the screen clock', () => {
    const screen = mount()
    expect(screen.attendance.today()).toBe('2026-07-03')
    screen.now = () => new Date(2026, 6, 5, 0, 30) // just after midnight: already Sunday locally
    expect(screen.attendance.today()).toBe('2026-07-05')
  })

  it('renders no style attribute and has no axe violation', async () => {
    const screen = mount()
    byLabel(screen, 'Inscrire sur Tournoi samedi 15:00–17:00').click()
    expect(screen.querySelectorAll('[style]')).toHaveLength(0)
    const results = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(results.violations).toEqual([])
  }, 20_000) // axe over a whole screen can exceed the 5 s default under load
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

  it('announces the name taken: « ajouté·e » online, « à envoyer » offline', () => {
    const screen = mount()
    byLabel(screen, 'Inscrire sur Tournoi samedi 15:00–17:00').click()
    const input = screen.querySelector<HTMLInputElement>('fest-programme form input')!
    const status = screen.querySelector('fest-programme form [role="status"]')!
    input.value = 'Jade'
    byText(screen, 'Valider')!.click()
    expect(status.textContent).toBe('Jade ajouté·e')
    screen.online = false
    input.value = 'Lou'
    byText(screen, 'Valider')!.click()
    expect(screen.querySelector('fest-programme form [role="status"]')!.textContent).toBe('Lou à envoyer')
  })

  it('announces the search result in a status region', () => {
    const screen = mount()
    const status = screen.programmePane.querySelector('[role="status"]')!
    expect(status.textContent).toBe('')
    const input = screen.querySelector<HTMLInputElement>('programme-filters-bar input')!
    input.value = 'tournoi'
    input.dispatchEvent(new Event('input'))
    expect(status.textContent).toBe('2 créneaux')
    input.value = 'ines'
    input.dispatchEvent(new Event('input'))
    expect(status.textContent).toBe('1 créneau')
    input.value = 'zzz'
    input.dispatchEvent(new Event('input'))
    expect(status.textContent).toBe('Aucun créneau ne correspond à ta recherche.')
    expect(screen.programmePane.querySelector('[role="status"]')).toBe(status)
  })

  it('announces the activities without slot to an admin only', () => {
    const view: FestView = { ...fixtureFest, activities: [...fixtureFest.activities, { id: 'tournoi-2', name: 'Tournoi libre', location: null, slots: [] }] }
    const announced = (role: 'admin' | 'staff', search: string) => {
      const screen = mount(new MemoryStore(), role)
      screen.view = view
      const input = screen.querySelector<HTMLInputElement>('programme-filters-bar input')!
      input.value = search
      input.dispatchEvent(new Event('input'))
      return screen.programmePane.querySelector('[role="status"]')!.textContent
    }
    expect(announced('admin', 'tournoi')).toBe('2 créneaux, 1 activité sans créneau')
    expect(announced('staff', 'tournoi')).toBe('2 créneaux')
    expect(announced('admin', 'libre')).toBe('1 activité sans créneau')
    expect(announced('staff', 'libre')).toBe('Aucun créneau ne correspond à ta recherche.')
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
    expect(screen.toast).toHaveBeenCalledWith({ message: "Tom non corrigé·e : cet élément n'existe plus.", waitForAction: true })
  })

  it('a refused change whose registration is gone meanwhile still names the person', async () => {
    const without = (id: string): FestView => ({ ...fixtureFest, activities: fixtureFest.activities.map(a => ({
      ...a, slots: a.slots.map(s => ({ ...s, registrations: s.registrations.filter(r => r.id !== id) })) })) })
    const screen = mount()
    let refuse!: (err: Error) => void
    screen.send = vi.fn(() => new Promise((_, reject) => { refuse = reject }))
    byLabel(screen, 'Désinscrire Noé').click()
    toastMock(screen).mockClear()
    screen.view = without('r-noe')
    refuse(new Error('Registration not found'))
    await flush()
    expect(toastMock(screen).mock.calls.map(c => c[0].message)).toEqual(["Noé non désinscrit·e : cet élément n'existe plus."])
  })

  describe('cancellations and corrections not sent yet', () => {
    const noeRow = (screen: FestScreen) =>
      [...screen.querySelectorAll('details[data-slot-id="tournoi-sam-15"] li')].find(li => li.textContent?.includes('Noé'))
    const actionStatus = (screen: FestScreen) => screen.programmePane.querySelectorAll(':scope > [role="status"]')[1]
    const withoutNoe: FestView = {
      ...fixtureFest,
      activities: fixtureFest.activities.map(a => a.id !== 'tournoi' ? a : {
        ...a,
        slots: a.slots.map(s => s.id !== 'tournoi-sam-15' ? s : { ...s, waitlistCount: 1, registrations: s.registrations.filter(r => r.id !== 'r-noe') }),
      }),
    }

    it('offline « Désinscrire »: the person stays, marked, its buttons inactive, and one toast says it (with « Annuler »)', async () => {
      const screen = mount()
      screen.online = false
      screen.send = vi.fn(() => new Promise(() => {})) // offline: waits for the reconnection
      const status = actionStatus(screen)
      expect(status.textContent).toBe('')
      byLabel(screen, 'Désinscrire Noé').click()
      expect(screen.send).toHaveBeenCalledTimes(1)
      expect(noeRow(screen)!.textContent).toContain('désinscription à envoyer')
      expect(screen.toast).toHaveBeenCalledTimes(1)
      const toast = toastMock(screen).mock.calls[0][0]
      expect(toast).toMatchObject({ message: 'Noé : désinscription à envoyer', actionLabel: 'Annuler' })
      await flush()
      expect(actionStatus(screen)).toBe(status)
      expect(status.textContent).toBe('') // the toast is the only announcement
      toast.onAction()
      expect(sendMock(screen).mock.calls[1][0]).toBe('RegisterToActivity')
      expect(sendMock(screen).mock.calls[1][1]).toMatchObject({ slotId: 'tournoi-sam-15', personName: 'Noé' })
      expect(byLabel(screen, 'Désinscrire Noé').getAttribute('aria-disabled')).toBe('true')
      byLabel(screen, 'Désinscrire Noé').click()
      byLabel(screen, 'Corriger Noé').click()
      expect(screen.send).toHaveBeenCalledTimes(2)
      expect(screen.querySelector('fest-programme form')).toBeNull()
    })

    it('offline « Désinscrire » an erased name: « Nom effacé : désinscription à envoyer », without « Annuler »', () => {
      const screen = mount()
      screen.online = false
      screen.send = vi.fn(() => new Promise(() => {}))
      screen.view = withRegistration({ id: 'r-x', personName: null })
      byLabel(screen, 'Désinscrire Nom effacé').click()
      expect(toastMock(screen).mock.calls[0][0]).toEqual({ message: 'Nom effacé : désinscription à envoyer' })
    })

    it('offline « Corriger »: the new name, marked « à envoyer », and it is announced', async () => {
      const screen = mount()
      screen.online = false
      screen.send = vi.fn(() => new Promise(() => {}))
      byLabel(screen, 'Corriger Tom').click()
      screen.querySelector<HTMLInputElement>('fest-programme form input')!.value = 'Marius'
      byText(screen, 'Enregistrer')!.click()
      await flush()
      expect(actionStatus(screen).textContent).toBe('Marius à envoyer')
      expect(byLabel(screen, 'Corriger Marius').getAttribute('aria-disabled')).toBe('true')
      expect(screen.querySelector('details[data-slot-id="tournoi-sam-15"]')!.textContent).not.toContain('Tom')
    })

    it('the status region is emptied before each new text: the same announcement twice is said twice', async () => {
      const screen = mount()
      screen.online = false
      screen.send = vi.fn(() => new Promise(() => {}))
      const correct = (name: string, to: string) => {
        byLabel(screen, `Corriger ${name}`).click()
        screen.querySelector<HTMLInputElement>('fest-programme form input')!.value = to
        byText(screen, 'Enregistrer')!.click()
      }
      correct('Tom', 'Marius')
      await flush()
      expect(actionStatus(screen).textContent).toBe('Marius à envoyer')
      correct('Noé', 'Marius')
      expect(actionStatus(screen).textContent).toBe('')
      await flush()
      expect(actionStatus(screen).textContent).toBe('Marius à envoyer')
    })

    it('online, nothing is announced in the status region (the toast says it)', async () => {
      const screen = mount()
      byLabel(screen, 'Désinscrire Noé').click()
      expect(actionStatus(screen).textContent).toBe('')
    })

    it('acknowledged: marked until the next state, which no longer has the person', async () => {
      const screen = mount()
      byLabel(screen, 'Désinscrire Noé').click()
      expect(noeRow(screen)!.textContent).toContain('désinscription à envoyer')
      await flush()
      expect(noeRow(screen)!.textContent).toContain('désinscription à envoyer')
      screen.view = withoutNoe
      expect(noeRow(screen)).toBeUndefined()
    })

    it('refused: the row is back to normal and the refusal is told', async () => {
      const screen = mount()
      screen.send = vi.fn().mockRejectedValue(new Error('Registration not found'))
      byLabel(screen, 'Désinscrire Noé').click()
      await flush()
      expect(noeRow(screen)!.textContent).not.toContain('à envoyer')
      expect(byLabel(screen, 'Désinscrire Noé').hasAttribute('aria-disabled')).toBe(false)
      expect(screen.toast).toHaveBeenCalledWith({ message: "Noé non désinscrit·e : cet élément n'existe plus." })
    })

    it('a cancellation found in the queue (after a reload) stays marked until the next state, even once the queue no longer has it', () => {
      const screen = mount()
      screen.queue = [{ module: 'fest', action: 'CancelRegistration', payload: { activityId: 'tournoi', slotId: 'tournoi-sam-15', registrationId: 'r-noe' } }]
      expect(noeRow(screen)!.textContent).toContain('désinscription à envoyer')
      screen.queue = []
      expect(noeRow(screen)!.textContent).toContain('désinscription à envoyer') // no brief return of the old row
      screen.view = withoutNoe
      expect(noeRow(screen)).toBeUndefined()
    })

    it('a queued cancellation refused after a reload (no promise): its row back to normal, « Noé non désinscrit·e : … »', () => {
      const screen = mount()
      const payload = { activityId: 'tournoi', slotId: 'tournoi-sam-15', registrationId: 'r-noe' }
      screen.queue = [{ module: 'fest', action: 'CancelRegistration', payload }]
      screen.queue = []
      screen.changeRefused({ action: 'CancelRegistration', error: 'Registration not found: r-noe', payload })
      expect(noeRow(screen)!.textContent).not.toContain('à envoyer')
      expect(toastMock(screen).mock.calls.map(c => c[0])).toEqual([{ message: "Noé non désinscrit·e : cet élément n'existe plus.", waitForAction: true }])
    })

    it('a queued correction refused after a reload: « Tom non corrigé·e : … » (the name the row shows again)', () => {
      const screen = mount()
      const payload = { activityId: 'tournoi', slotId: 'tournoi-sam-15', registrationId: 'r-tom', personName: 'Marius' }
      screen.queue = [{ module: 'fest', action: 'UpdateRegistration', payload }]
      screen.changeRefused({ action: 'UpdateRegistration', error: 'boom', payload })
      expect(toastMock(screen).mock.calls.map(c => c[0])).toEqual([{ message: 'Tom non corrigé·e : action impossible.', waitForAction: true }])
    })

    it('a refused change whose registration is gone: the corrected name, or the reason alone for a cancellation', () => {
      const screen = mount()
      screen.changeRefused({ action: 'UpdateRegistration', error: 'Registration not found: r-z', payload: { activityId: 'tournoi', slotId: 'tournoi-sam-15', registrationId: 'r-z', personName: 'Zoé' } })
      screen.changeRefused({ action: 'CancelRegistration', error: 'Registration not found: r-z', payload: { activityId: 'tournoi', slotId: 'tournoi-sam-15', registrationId: 'r-z' } })
      expect(toastMock(screen).mock.calls.map(c => c[0])).toEqual([
        { message: "Zoé non corrigé·e : cet élément n'existe plus.", waitForAction: true },
        { message: "Cet élément n'existe plus.", waitForAction: true },
      ])
    })

    it('a refusal with a live promise is told once, by the promise', async () => {
      const screen = mount()
      let refuse!: (err: Error) => void
      screen.send = vi.fn(() => new Promise((_, reject) => { refuse = reject }))
      byLabel(screen, 'Désinscrire Noé').click()
      toastMock(screen).mockClear()
      const payload = { activityId: 'tournoi', slotId: 'tournoi-sam-15', registrationId: 'r-noe' }
      // The connection reports the refusal first, then rejects the promise.
      screen.changeRefused({ action: 'CancelRegistration', error: 'Registration not found: r-noe', payload })
      refuse(new Error('Registration not found: r-noe'))
      await flush()
      expect(toastMock(screen).mock.calls.map(c => c[0])).toEqual([{ message: "Noé non désinscrit·e : cet élément n'existe plus." }])
      expect(noeRow(screen)!.textContent).not.toContain('à envoyer')
    })

    it('a search finds a corrected name not sent yet', () => {
      const screen = mount()
      screen.queue = [{ module: 'fest', action: 'UpdateRegistration', payload: { activityId: 'tournoi', slotId: 'tournoi-sam-15', registrationId: 'r-tom', personName: 'Marius' } }]
      const input = screen.querySelector<HTMLInputElement>('programme-filters-bar input')!
      input.value = 'marius'
      input.dispatchEvent(new Event('input'))
      expect(screen.programmePane.querySelector('[role="status"]')!.textContent).toBe('1 créneau')
      expect(screen.querySelector('details[data-slot-id="tournoi-sam-15"]')!.textContent).toContain('Marius')
    })
  })

  it('offline: a queued registration shows « à envoyer », then one toast when it lands on the waitlist', () => {
    const screen = mount()
    screen.queue = [{ module: 'fest', action: 'RegisterToActivity',
      payload: { activityId: 'tournoi', slotId: 'tournoi-sam-15', registrationId: 'r-q', personName: 'Léa' } }]
    const details = screen.querySelector<HTMLDetailsElement>('details[data-slot-id="tournoi-sam-15"]')!
    expect(details.querySelector('summary')!.textContent).toBe('2 inscrit·es, 2 en attente, 1 à envoyer')
    expect(details.textContent).toContain('à envoyer')
    screen.queue = []
    const waitlisted = withRegistration({ id: 'r-q', personName: null, waitlisted: true, rank: 1 })
    screen.view = waitlisted
    expect(screen.toast).toHaveBeenCalledTimes(1)
    expect(screen.toast).toHaveBeenCalledWith({ message: "Léa est en liste d'attente (1re) pour Tournoi 15:00", waitForAction: true })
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
    // Acknowledged: still « à envoyer » while the state does not have it…
    screen.view = fixtureFest
    expect(screen.querySelector('details[data-slot-id="tournoi-dim-15"]')!.textContent).toContain('à envoyer')
    // …then the projected row replaces it, shown once.
    const { registrationId } = sendMock(screen).mock.calls[0][1] as { registrationId: string }
    screen.view = {
      ...fixtureFest,
      activities: fixtureFest.activities.map(a => a.id !== 'tournoi' ? a : {
        ...a,
        slots: a.slots.map(s => s.id !== 'tournoi-dim-15' ? s : {
          ...s, registeredCount: 1,
          registrations: [{ id: registrationId, personName: 'Jade', waitlisted: false, rank: null, promotedAt: null }],
        }),
      }),
    }
    const after = screen.querySelector<HTMLDetailsElement>('details[data-slot-id="tournoi-dim-15"]')!
    expect(after.textContent).not.toContain('à envoyer')
    expect(after.textContent!.match(/Jade/g)).toHaveLength(1)
  })

  it('a refused queued registration disappears with the refusal message', () => {
    const screen = mount()
    const payload = { activityId: 'tournoi', slotId: 'tournoi-dim-15', registrationId: 'r-q', personName: 'Jade' }
    screen.queue = [{ module: 'fest', action: 'RegisterToActivity', payload }]
    screen.queue = []
    screen.registrationRefused({ error: 'Slot not found: tournoi-dim-15', payload })
    expect(screen.querySelector('details[data-slot-id="tournoi-dim-15"]')).toBeNull()
    expect(screen.toast).toHaveBeenCalledWith({ message: "Jade non inscrit·e : cet élément n'existe plus.", waitForAction: true })
    screen.registrationRefused({ error: 'forbidden', payload })
    expect(screen.toast).toHaveBeenCalledTimes(1)
  })

  it('a refused registration without a name in its payload keeps the plain refusal message', () => {
    const screen = mount()
    screen.registrationRefused({ error: 'Slot not found: tournoi-dim-15', payload: { registrationId: 'r-q' } })
    expect(screen.toast).toHaveBeenCalledWith({ message: "Cet élément n'existe plus.", waitForAction: true })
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

  describe('a search without result', () => {
    function searchNothing() {
      const screen = mount()
      screen.querySelector<HTMLButtonElement>('programme-filters-bar button[data-day="dimanche"]')!.click()
      const input = screen.querySelector<HTMLInputElement>('programme-filters-bar input')!
      input.value = 'zzz'
      input.dispatchEvent(new Event('input'))
      return { screen, input }
    }

    it('« Effacer la recherche » empties it, keeps the chosen days and focuses the field', () => {
      const { screen, input } = searchNothing()
      expect(screen.querySelector('fest-programme p')!.textContent).toBe('Aucun créneau ne correspond à ta recherche.')
      byText(screen, 'Effacer la recherche')!.click()
      expect(input.value).toBe('')
      expect(document.activeElement).toBe(input)
      expect(screen.querySelector('programme-filters-bar button[data-day="dimanche"]')!.getAttribute('aria-pressed')).toBe('true')
      expect([...screen.querySelectorAll('li[data-slot-id]')].map(li => li.getAttribute('data-slot-id'))).toEqual(['quiz-dim-14', 'tournoi-dim-15'])
      expect(screen.programmePane.querySelector('[role="status"]')!.textContent).toBe('')
    })

    it('the button keeps the focus across a state; once a slot matches, the search field takes it', () => {
      const { screen, input } = searchNothing()
      byText(screen, 'Effacer la recherche')!.focus()
      screen.view = { ...fixtureFest }
      expect(document.activeElement).toBe(byText(screen, 'Effacer la recherche'))
      screen.view = { ...fixtureFest, activities: fixtureFest.activities.map(a => a.id === 'quiz' ? { ...a, name: 'Quiz zzz' } : a) }
      expect(document.activeElement).toBe(input)
    })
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

  it('puts « + Nouvelle activité » in the header of « Programme », for an admin only', () => {
    const section = mount(new MemoryStore(), 'admin').querySelector('programme-filters-bar')!.closest('section.ds-section')!
    const title = section.querySelector(':scope > .ds-section__header h2')!
    expect(title.textContent).toBe('Programme')
    expect(section.getAttribute('aria-labelledby')).toBe(title.id)
    const add = section.querySelector<HTMLButtonElement>('.ds-section__actions [data-key="new-activity"]')!
    expect([add.textContent, add.className, add.hidden]).toEqual(['+ Nouvelle activité', 'ds-button ds-button--secondary', false])
    document.body.replaceChildren()
    expect(mount().querySelector<HTMLButtonElement>('[data-key="new-activity"]')!.hidden).toBe(true)
  })

  it('keeps the search text, its node and its focus when a new state arrives', () => {
    const screen = mount()
    const input = screen.querySelector<HTMLInputElement>('programme-filters-bar input')!
    input.focus()
    input.value = 'tour'
    input.dispatchEvent(new Event('input'))
    screen.view = { ...fixtureFest }
    expect(screen.querySelector('programme-filters-bar input')).toBe(input)
    expect(input.value).toBe('tour')
    expect(document.activeElement).toBe(input)
  })

  it('keeps the focus on the same key after a new state', () => {
    const screen = mount()
    byLabel(screen, 'Inscrire sur Quiz dimanche 14:00–15:00').focus()
    screen.view = { ...fixtureFest }
    expect(document.activeElement).toBe(byLabel(screen, 'Inscrire sur Quiz dimanche 14:00–15:00'))
    expect((document.activeElement as HTMLElement).dataset.key).toBe('register:quiz-dim-14')
  })
})

describe('FestScreen: before the first state', () => {
  const OFFLINE = "Hors ligne. Les données s'afficheront au retour de la connexion."

  function waiting(section: FestSection = 'programme') {
    const screen = document.createElement('fest-screen') as FestScreen
    screen.viewStore = new MemoryStore(section)
    document.body.append(screen)
    const panes = [screen.programmePane, screen.entriesPane, screen.attendancePane]
    const region = [...screen.querySelectorAll('[role="status"]')].find(r => !panes.some(p => p.contains(r)))!
    return { screen, region, shown: () => panes.map(p => !p.hidden) }
  }

  it('says it is loading, without the programme; then the same region is empty and the programme is there', () => {
    const { screen, region, shown } = waiting()
    expect(region.textContent).toBe('Chargement…')
    expect(region.closest('[hidden]')).toBeNull()
    expect(shown()).toEqual([false, false, false])
    screen.view = fixtureFest
    expect(region.isConnected).toBe(true)
    expect(region.textContent).toBe('')
    expect(shown()).toEqual([true, false, false])
  })

  it('shares a tight stack with the panes, so that the empty region takes no gap', () => {
    const { screen, region } = waiting()
    expect(region.parentElement!.className).toBe('ds-stack ds-stack--tight')
    expect([...region.parentElement!.children]).toEqual([region, screen.programmePane, screen.entriesPane, screen.attendancePane])
  })

  it('hides the attendance too, but the entry counter stays usable, loading', () => {
    const { screen, region, shown } = waiting('attendance')
    expect(shown()).toEqual([false, false, false])
    choose(screen, 'Entrées')
    expect(region.textContent).toBe('Chargement…')
    expect(shown()).toEqual([false, true, false])
    expect(screen.entryCounter.loading).toBe(true)
    choose(screen, 'Fréquentation')
    screen.view = fixtureFest
    expect(shown()).toEqual([false, false, true])
    expect(screen.entryCounter.loading).toBe(false)
  })

  it('says it is offline once the connection is lost, then loading again when it is back', () => {
    const { screen, region, shown } = waiting()
    expect(screen.connectionLost).toBe(false)
    screen.connectionLost = true
    expect(region.textContent).toBe(OFFLINE)
    expect(shown()).toEqual([false, false, false])
    screen.connectionLost = false
    expect(region.textContent).toBe('Chargement…')
  })

  it('a connection lost after the first state hides nothing', () => {
    const { screen, region, shown } = waiting()
    screen.view = fixtureFest
    screen.connectionLost = true
    expect(region.textContent).toBe('')
    expect(shown()).toEqual([true, false, false])
  })

  it('a queue read before the first state does not count as data', () => {
    const { screen, region, shown } = waiting()
    screen.queue = []
    screen.editionDays = fixtureEditionDays
    expect(region.textContent).toBe('Chargement…')
    expect(shown()).toEqual([false, false, false])
    expect(screen.entryCounter.loading).toBe(true)
  })
})

describe('FestScreen › late messages wait behind an open « Annuler »', () => {
  const NOE = { activityId: 'tournoi', slotId: 'tournoi-sam-15', registrationId: 'r-noe' }

  function mountWithToaster() {
    const screen = mount(new MemoryStore(), 'admin')
    const toaster = document.createElement('ds-toaster')
    document.body.append(toaster)
    screen.toast = o => toaster.show(o)
    return { screen, message: () => document.querySelector('.ds-toast__message')?.textContent }
  }

  function deleteSundaySlot(screen: FestScreen) {
    activityRow(screen, 'tournoi').click()
    byLabel(screen.querySelector('ds-drawer')!, 'Supprimer le créneau dimanche 15:00–17:00').click()
  }

  it.each<[string, (screen: FestScreen) => void, string]>([
    ['a registration lands on the waitlist', screen => {
      screen.queue = [{ module: 'fest', action: 'RegisterToActivity', payload: { ...NOE, registrationId: 'r-q', personName: 'Jade' } }]
      screen.view = withRegistration({ id: 'r-q', waitlisted: true, rank: 3 })
    }, "Jade est en liste d'attente (3e) pour Tournoi 15:00"],
    ['a queued registration is refused', screen =>
      screen.registrationRefused({ error: 'boom', payload: { ...NOE, registrationId: 'r-q', personName: 'Jade' } }),
    'Jade non inscrit·e : action impossible.'],
    ['a queued cancellation is refused', screen =>
      screen.changeRefused({ action: 'CancelRegistration', error: 'boom', payload: NOE }),
    'Noé non désinscrit·e : action impossible.'],
  ])('%s', (_, arrive, late) => {
    const { screen, message } = mountWithToaster()
    deleteSundaySlot(screen)
    arrive(screen)
    expect(message()).toBe('Créneau supprimé')
    byText(document, 'Annuler')!.click()
    expect(screen.querySelector('li[data-slot-id="tournoi-dim-15"]')).not.toBeNull()
    expect(sendMock(screen)).not.toHaveBeenCalled()
    expect(message()).toBe(late)
  })

  it('a correction sent before the deletion is refused', async () => {
    const { screen, message } = mountWithToaster()
    sendMock(screen).mockRejectedValue(new Error('Registration not found'))
    byLabel(screen, 'Corriger Tom').click()
    screen.querySelector<HTMLInputElement>('fest-programme form input')!.value = 'Thomas'
    byText(screen, 'Enregistrer')!.click()
    deleteSundaySlot(screen)
    await flush()
    expect(message()).toBe('Créneau supprimé')
    byText(document.querySelector('.ds-toast')!, 'Annuler')!.click()
    expect(sendMock(screen).mock.calls.map(c => c[0])).toEqual(['UpdateRegistration'])
    expect(message()).toBe("Tom non corrigé·e : cet élément n'existe plus.")
  })

  it('a cancellation sent before the deletion is refused', async () => {
    const { screen, message } = mountWithToaster()
    sendMock(screen).mockRejectedValue(new Error('Registration not found'))
    byLabel(screen, 'Désinscrire Noé').click()
    deleteSundaySlot(screen)
    await flush()
    expect(message()).toBe('Créneau supprimé')
    byText(document.querySelector('.ds-toast')!, 'Annuler')!.click()
    expect(sendMock(screen).mock.calls.map(c => c[0])).toEqual(['CancelRegistration'])
    expect(message()).toBe("Noé non désinscrit·e : cet élément n'existe plus.")
  })

  it('but the refusal of a cancellation takes the place of its own « Noé désinscrit·e », no longer true', async () => {
    const { screen, message } = mountWithToaster()
    sendMock(screen).mockRejectedValue(new Error('Registration not found'))
    byLabel(screen, 'Désinscrire Noé').click()
    expect(message()).toBe('Noé désinscrit·e')
    await flush()
    expect(message()).toBe("Noé non désinscrit·e : cet élément n'existe plus.")
  })
})

describe('FestScreen › activity drawer (admin)', () => {
  const adminScreen = () => mount(new MemoryStore(), 'admin')
  const drawerOf = (screen: FestScreen) => screen.querySelector('ds-drawer')!
  const lastToast = (screen: FestScreen) => toastMock(screen).mock.calls.at(-1)![0] as {
    message: string; actionLabel?: string; onAction?: () => void; onClose?: (reason: string) => void
  }
  const slotButton = (screen: FestScreen, label: string) => byLabel(drawerOf(screen), label)
  const inField = (root: ParentNode, label: string) => {
    const lab = [...root.querySelectorAll('label')].find(l => l.textContent === label)!
    return root.querySelector<HTMLInputElement>(`#${lab.htmlFor}`)!
  }

  it('a slot of Tournoi opens a drawer titled with the activity name', () => {
    const screen = adminScreen()
    activityRow(screen, 'tournoi').click()
    expect(drawerOf(screen).getAttribute('heading')).toBe('Tournoi')
    expect(inField(drawerOf(screen), 'Nom').value).toBe('Tournoi')
  })

  it('« + Nouvelle activité » opens a drawer with that title', () => {
    const screen = adminScreen()
    byText(screen, '+ Nouvelle activité')!.click()
    expect(drawerOf(screen).getAttribute('heading')).toBe('Nouvelle activité')
  })

  it('creating « Tournoi » sends CreateActivity and adopts the new activity', async () => {
    const screen = adminScreen()
    screen.view = { ...fixtureFest, activities: [] }
    byText(screen, '+ Nouvelle activité')!.click()
    const name = inField(drawerOf(screen), 'Nom')
    name.value = 'Quiz musical'
    name.dispatchEvent(new Event('blur'))
    await flush()
    expect(sendMock(screen)).toHaveBeenCalledWith('CreateActivity', { name: 'Quiz musical' })
    screen.view = { ...fixtureFest, activities: [{ id: 'qm', name: 'Quiz musical', location: null, slots: [] }] }
    expect(drawerOf(screen).getAttribute('heading')).toBe('Quiz musical')
  })

  it('a slot deletion hides the slot at once, « Annuler » brings it back and sends nothing', () => {
    const screen = adminScreen()
    activityRow(screen, 'tournoi').click()
    slotButton(screen, 'Supprimer le créneau samedi 15:00–17:00').click()
    expect(lastToast(screen).message).toBe('Créneau supprimé avec 4 inscriptions')
    expect(lastToast(screen).actionLabel).toBe('Annuler')
    expect(screen.querySelector('li[data-slot-id="tournoi-sam-15"]')).toBeNull()
    expect(drawerOf(screen).querySelector('[aria-label="Modifier le créneau samedi 15:00–17:00"]')).toBeNull()
    lastToast(screen).onAction!()
    lastToast(screen).onClose!('action')
    expect(screen.querySelector('li[data-slot-id="tournoi-sam-15"]')).not.toBeNull()
    expect(sendMock(screen)).not.toHaveBeenCalledWith('RemoveSlotFromActivity', expect.anything())
  })

  it('sends RemoveSlotFromActivity when the toast closes otherwise', () => {
    const screen = adminScreen()
    activityRow(screen, 'tournoi').click()
    slotButton(screen, 'Supprimer le créneau dimanche 15:00–17:00').click()
    expect(lastToast(screen).message).toBe('Créneau supprimé')
    lastToast(screen).onClose!('dismiss')
    expect(sendMock(screen)).toHaveBeenCalledWith('RemoveSlotFromActivity', { activityId: 'tournoi', slotId: 'tournoi-dim-15', registrationIds: [] })
  })

  it('an activity deletion closes the drawer and sends DeleteActivity once the toast closes', () => {
    const screen = adminScreen()
    activityRow(screen, 'quiz').click()
    byText(drawerOf(screen), "Supprimer l'activité")!.click()
    expect(lastToast(screen).message).toBe('Activité supprimée avec 1 inscription')
    expect(activityRow(screen, 'quiz')).toBeNull()
    expect(document.activeElement).toBe(screen.querySelector('[data-key="new-activity"]'))
    lastToast(screen).onClose!('dismiss')
    expect(sendMock(screen)).toHaveBeenCalledWith('DeleteActivity', { activityId: 'quiz', registrationIds: ['r-zoe'] })
  })

  it('a refused deletion does not cancel the « Annuler » of the next one', async () => {
    const screen = adminScreen()
    const toaster = document.createElement('ds-toaster')
    document.body.append(toaster)
    screen.toast = o => toaster.show(o)
    sendMock(screen).mockRejectedValue(new Error('boom'))
    const toastText = () => document.querySelector('.ds-toast__message')!.textContent
    activityRow(screen, 'tournoi').click()
    slotButton(screen, 'Supprimer le créneau samedi 15:00–17:00').click()
    slotButton(screen, 'Supprimer le créneau dimanche 15:00–17:00').click()
    await flush()
    expect(sendMock(screen).mock.calls.map(c => [c[0], c[1].slotId])).toEqual([['RemoveSlotFromActivity', 'tournoi-sam-15']])
    expect(toastText()).toBe('Créneau supprimé')
    byText(document, 'Annuler')!.click()
    expect(screen.querySelector('li[data-slot-id="tournoi-dim-15"]')).not.toBeNull()
    expect(sendMock(screen)).toHaveBeenCalledTimes(1)
    expect(toastText()).toBe('Créneau samedi 15:00–17:00 (Tournoi) non supprimé : action impossible.')
  })

  it('a refused activity deletion names the activity, and why', async () => {
    const screen = adminScreen()
    sendMock(screen).mockRejectedValue(new Error('Registrations changed since the deletion was decided'))
    activityRow(screen, 'quiz').click()
    byText(drawerOf(screen), "Supprimer l'activité")!.click()
    lastToast(screen).onClose!('dismiss')
    await flush()
    expect(lastToast(screen)).toEqual({ message: 'Activité « Quiz » non supprimée : les inscriptions ont changé entre-temps.', waitForAction: true })
  })

  it('pagehide sends what is waiting, once', () => {
    const screen = adminScreen()
    activityRow(screen, 'tournoi').click()
    slotButton(screen, 'Supprimer le créneau dimanche 15:00–17:00').click()
    window.dispatchEvent(new Event('pagehide'))
    lastToast(screen).onClose!('dismiss')
    const sent = sendMock(screen).mock.calls.filter(c => c[0] === 'RemoveSlotFromActivity')
    expect(sent).toHaveLength(1)
  })

  it('gives the focus back to the very slot that opened the drawer', () => {
    const screen = adminScreen()
    const sunday = () => screen.querySelector<HTMLButtonElement>('[data-key="activity-slot:tournoi-dim-15"]')!
    sunday().click()
    screen.view = { ...fixtureFest } // the rows are rebuilt while the drawer is open
    drawerOf(screen).close()
    expect(document.activeElement).toBe(sunday())
  })

  it('that slot deleted in the drawer: the focus goes to another slot of the activity', () => {
    const screen = adminScreen()
    screen.querySelector<HTMLButtonElement>('[data-key="activity-slot:tournoi-dim-15"]')!.click()
    slotButton(screen, 'Supprimer le créneau dimanche 15:00–17:00').click()
    drawerOf(screen).close()
    expect((document.activeElement as HTMLElement).dataset.key).toBe('activity-slot:tournoi-sam-15')
  })

  it('an activity losing its last slot gives the focus to its « Sans créneau » row when the drawer closes', () => {
    const screen = adminScreen()
    activityRow(screen, 'quiz').click()
    slotButton(screen, 'Supprimer le créneau dimanche 14:00–15:00').click()
    drawerOf(screen).close()
    expect((document.activeElement as HTMLElement).dataset.key).toBe('activity:quiz')
  })

  it.each([
    ['« Annuler »', (toast: Element) => byText(toast, 'Annuler')!],
    ['« Fermer », then a refusal', (toast: Element) => toast.querySelector<HTMLButtonElement>('.ds-toast__close')!],
  ])('the last slot coming back after the drawer closed (%s): the focus goes to that slot', async (_, buttonOf) => {
    const screen = adminScreen()
    const toaster = document.createElement('ds-toaster')
    document.body.append(toaster)
    screen.toast = o => toaster.show(o)
    sendMock(screen).mockRejectedValue(new Error('Accès refusé'))
    activityRow(screen, 'quiz').click()
    slotButton(screen, 'Supprimer le créneau dimanche 14:00–15:00').click()
    drawerOf(screen).close()
    expect((document.activeElement as HTMLElement).dataset.key).toBe('activity:quiz')
    const button = buttonOf(document.querySelector('.ds-toast')!)
    button.focus()
    button.click()
    await flush()
    expect((document.activeElement as HTMLElement).dataset.key).toBe('activity-slot:quiz-dim-14')
  })

  it('an activity getting its first slot gives the focus to that slot when the drawer closes', () => {
    const screen = adminScreen()
    const quiz = fixtureFest.activities.find(a => a.id === 'quiz')!
    screen.view = { ...fixtureFest, activities: [{ ...quiz, slots: [] }] }
    screen.querySelector<HTMLButtonElement>('[data-key="activity:quiz"]')!.click()
    screen.view = { ...fixtureFest, activities: [quiz] }
    drawerOf(screen).close()
    expect((document.activeElement as HTMLElement).dataset.key).toBe('activity-slot:quiz-dim-14')
  })

  it('« + Nouvelle activité » gets the focus back', () => {
    const screen = adminScreen()
    byText(screen, '+ Nouvelle activité')!.click()
    drawerOf(screen).close()
    expect(document.activeElement).toBe(byText(screen, '+ Nouvelle activité'))
  })

  it('two activities with the same name: each row opens its own', () => {
    const screen = adminScreen()
    const quiz = fixtureFest.activities.find(a => a.id === 'quiz')!
    screen.view = {
      ...fixtureFest,
      activities: [...fixtureFest.activities, { ...quiz, id: 'quiz2', slots: quiz.slots.map(s => ({ ...s, id: 'quiz2-dim', activityId: 'quiz2', registrations: [], registeredCount: 0 })) }],
    }
    for (const id of ['quiz', 'quiz2']) {
      activityRow(screen, id).click()
      expect(screen.querySelector('activity-drawer')!.activityId).toBe(id)
      drawerOf(screen).close()
    }
  })

  it('has no axe violation with the drawer open', async () => {
    const screen = adminScreen()
    activityRow(screen, 'tournoi').click()
    const results = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(results.violations).toEqual([])
  }, 20_000) // axe over a whole screen can exceed the 5 s default under load
})
