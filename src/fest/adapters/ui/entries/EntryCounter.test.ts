import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import axe from 'axe-core'
import './EntryCounter'
import '../../../../design-system/components/DsToaster'
import type { EntryCounter } from './EntryCounter'
import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import type { EntryView } from '../../../application/programme/FestView'
import type { QueuedEntryCommand } from '../../../application/entries/entriesView'
import { at, fixtureEntries } from '../../../application/entries/fixtureEntries'
import { MAX_ENTRY_COUNT } from '../../../domain/model/Entry'

const NOW = at(15, 0)

function mount(entries: readonly EntryView[] = fixtureEntries, queue: QueuedEntryCommand[] = []) {
  const counter = document.createElement('entry-counter') as EntryCounter
  counter.send = vi.fn().mockResolvedValue({})
  counter.toast = vi.fn()
  counter.pendingCommands = () => queue
  counter.now = () => NOW
  counter.view = { activities: [], entries: [...entries] }
  const main = document.createElement('main')
  main.append(counter)
  document.body.append(main)
  return { counter, queue, send: counter.send as ReturnType<typeof vi.fn>, toast: counter.toast as ReturnType<typeof vi.fn> }
}

const form = (c: EntryCounter) => c.querySelector('.ds-card')!
const stepper = (root: ParentNode, label: string) => root.querySelector<HTMLElement & { value: number }>(`ds-stepper[label="${label}"]`)!
const byLabel = (root: ParentNode, label: string) => root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!
const byText = (root: ParentNode, text: string) =>
  [...root.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.trim() === text)!
const validate = (c: EntryCounter) =>
  [...c.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent?.startsWith("Valider l'entrée"))!
const press = (root: ParentNode, label: string, times = 1) => { for (let i = 0; i < times; i++) byLabel(root, label).click() }
const figure = (c: EntryCounter, label: string) =>
  [...c.querySelectorAll('.ds-figures__item')].find(i => i.querySelector('dt')?.textContent === label)?.querySelector('dd')?.textContent
const rows = (c: EntryCounter) => [...c.querySelectorAll('ul.ds-list > li')].map(li => li.querySelector('.ds-list__title')?.textContent ?? '')
const lastToast = (toast: ReturnType<typeof vi.fn>) => toast.mock.calls.at(-1)![0] as ToastOptions
const flush = () => new Promise(resolve => setTimeout(resolve, 0))

afterEach(() => document.body.replaceChildren())

describe('<entry-counter>', () => {
  it('keeps the text of an entry on its line: on a phone its buttons go below, together', () => {
    const { counter } = mount()
    const items = [...counter.querySelectorAll('.ds-list > li > .ds-list__item')]
    expect(items.length).toBeGreaterThan(0)
    expect(items.every(i => i.classList.contains('ds-list__item--line') && i.nextElementSibling!.matches('.ds-list__actions'))).toBe(true)
  })

  it('follows the spacing rule: totals and form in a stack, then the section « Dernières saisies »', () => {
    const { counter } = mount()
    expect(counter.classList.contains('ds-sections')).toBe(true)
    expect(counter.classList.contains('ds-stack')).toBe(false)
    const [top, section] = [...counter.children]
    expect(counter.children).toHaveLength(2)
    expect(top.className).toBe('ds-stack')
    expect([...top.children]).toEqual([counter.querySelector('dl.ds-figures'), form(counter)])
    expect(section.tagName).toBe('SECTION')
    expect(section.className).toBe('ds-section')
    const heading = section.querySelector('h2')!
    expect(heading.textContent).toBe('Dernières saisies')
    expect(heading.id).not.toBe('')
    expect(section.getAttribute('aria-labelledby')).toBe(heading.id)
    expect(section.querySelector('ul.ds-list')).not.toBeNull()
  })

  it('puts « Enregistrer » and « Annuler » of a correction side by side in ds-actions', () => {
    const { counter } = mount()
    byLabel(counter, 'Modifier la saisie de 14:32 (2 adultes, 1 enfant)').click()
    const row = counter.querySelector('ul.ds-list > li')!
    const actions = byText(row, 'Enregistrer').parentElement!
    expect(actions.className).toBe('ds-actions')
    expect([...actions.children].map(b => b.textContent)).toEqual(['Enregistrer', 'Annuler'])
  })

  it('shows the totals of the whole entrance as key figures', () => {
    const { counter } = mount()
    expect(counter.querySelector('dl.ds-figures')).not.toBeNull()
    expect(figure(counter, 'Total')).toBe('14')
    expect(figure(counter, 'Adultes')).toBe('8')
    expect(figure(counter, 'Enfants')).toBe('6')
  })

  it('starts at 1 adult, 0 child, and names the group size on the validate button', () => {
    const { counter } = mount()
    expect(stepper(form(counter), 'Adultes').value).toBe(1)
    expect(stepper(form(counter), 'Enfants').value).toBe(0)
    expect(stepper(form(counter), 'Adultes').getAttribute('max')).toBe(String(MAX_ENTRY_COUNT))
    expect(validate(counter).textContent).toBe("Valider l'entrée : 1 pers.")
    press(form(counter), 'Augmenter Adultes')
    press(form(counter), 'Augmenter Enfants', 2)
    expect(validate(counter).textContent).toBe("Valider l'entrée : 4 pers.")
  })

  it('records the group with the click time, resets the steppers, focuses « Adultes » and offers « Annuler »', () => {
    const { counter, send, toast } = mount()
    press(form(counter), 'Augmenter Adultes')
    press(form(counter), 'Augmenter Enfants', 2)
    validate(counter).click()
    expect(send).toHaveBeenCalledTimes(1)
    const [action, payload] = send.mock.calls[0] as [string, { entryId: string; adults: number; children: number; recordedAt: number }]
    expect(action).toBe('RecordEntry')
    expect(payload).toEqual({ entryId: expect.any(String), adults: 2, children: 2, recordedAt: NOW })
    expect(payload.entryId).not.toBe('')
    expect(stepper(form(counter), 'Adultes').value).toBe(1)
    expect(stepper(form(counter), 'Enfants').value).toBe(0)
    expect(document.activeElement).toBe(byLabel(form(counter), 'Augmenter Adultes'))
    const t = lastToast(toast)
    expect(t.message).toBe('Entrée enregistrée : 4 pers.')
    expect(t.actionLabel).toBe('Annuler')
    t.onAction!()
    expect(send).toHaveBeenLastCalledWith('DeleteEntry', { entryId: payload.entryId })
  })

  it('refuses an empty group: aria-disabled button, exact message, nothing sent', () => {
    const { counter, send } = mount()
    press(form(counter), 'Diminuer Adultes')
    const button = validate(counter)
    expect(button.textContent).toBe("Valider l'entrée : 0 pers.")
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.disabled).toBe(false)
    expect(form(counter).textContent).toContain('Ajoute au moins une personne.')
    button.click()
    expect(send).not.toHaveBeenCalled()
    press(form(counter), 'Augmenter Enfants')
    expect(validate(counter).hasAttribute('aria-disabled')).toBe(false)
    expect(form(counter).textContent).not.toContain('Ajoute au moins une personne.')
  })

  it('lists the 3 latest entries of the entrance, most recent first, with named actions', () => {
    const { counter } = mount()
    expect(counter.querySelector('h2')?.textContent).toBe('Dernières saisies')
    expect(rows(counter)).toEqual(['14:32 2 adultes, 1 enfant', '14:20 3 adultes', '13:15 2 adultes, 2 enfants'])
    expect(byLabel(counter, 'Modifier la saisie de 14:32 (2 adultes, 1 enfant)').textContent).toBe('Modifier')
    expect(byLabel(counter, 'Supprimer la saisie de 14:32 (2 adultes, 1 enfant)').textContent).toBe('Supprimer')
  })

  it('names the row buttons after the time and the group, so entries of the same minute differ', () => {
    const { counter } = mount([
      { id: 'a', adults: 2, children: 1, recordedAt: at(14, 32) },
      { id: 'b', adults: 1, children: 0, recordedAt: at(14, 32) + 20_000 },
    ])
    expect(byLabel(counter, 'Modifier la saisie de 14:32 (1 adulte)')).not.toBeNull()
    expect(byLabel(counter, 'Modifier la saisie de 14:32 (2 adultes, 1 enfant)')).not.toBeNull()
    expect(byLabel(counter, 'Supprimer la saisie de 14:32 (1 adulte)')).not.toBeNull()
  })

  it('while a row is edited, every button of the page has its own name', () => {
    const { counter } = mount()
    byLabel(counter, 'Modifier la saisie de 14:32 (2 adultes, 1 enfant)').click()
    const names = [...counter.querySelectorAll('button')].map(b => b.getAttribute('aria-label') ?? b.textContent?.trim())
    expect(names).toContain('Augmenter Adultes')
    expect(names).toContain('Augmenter Adultes (saisie de 14:32)')
    expect(new Set(names).size).toBe(names.length)
  })

  it('says so when there is no entry yet', () => {
    const { counter } = mount([])
    expect(counter.textContent).toContain("Aucune saisie pour l'instant.")
    expect(figure(counter, 'Total')).toBe('0')
  })

  it('offline: a queued entry counts in the totals at once and shows « à envoyer »', () => {
    const queue: QueuedEntryCommand[] = []
    const { counter, send } = mount(fixtureEntries, queue)
    send.mockImplementation((action: string, payload: unknown) => {
      queue.push({ module: 'fest', action, payload })
      return new Promise(() => {}) // never acknowledged while offline
    })
    press(form(counter), 'Augmenter Enfants')
    validate(counter).click()
    expect(figure(counter, 'Total')).toBe('16')
    expect(figure(counter, 'Enfants')).toBe('7')
    expect(rows(counter)[0]).toBe('15:00 1 adulte, 1 enfant')
    expect(counter.querySelector('ul.ds-list > li .ds-list__meta')?.textContent).toBe('à envoyer')
  })

  it('while loading, an entry can be recorded and shows « à envoyer », without totals', () => {
    const queue: QueuedEntryCommand[] = []
    const { counter, send } = mount([], queue)
    send.mockImplementation((action: string, payload: unknown) => {
      queue.push({ module: 'fest', action, payload })
      return new Promise(() => {}) // never acknowledged while offline
    })
    const figures = counter.querySelector<HTMLElement>('dl.ds-figures')!
    const section = counter.querySelector<HTMLElement>('section')!
    expect(counter.loading).toBe(false)
    expect(figures.hidden).toBe(false)
    counter.loading = true
    expect(counter.loading).toBe(true)
    expect(figures.hidden).toBe(true)
    expect(counter.textContent).not.toContain("Aucune saisie pour l'instant.")
    expect(section.hidden).toBe(true) // no title above nothing
    validate(counter).click()
    expect(send).toHaveBeenCalledWith('RecordEntry', expect.objectContaining({ adults: 1, children: 0 }))
    expect(section.hidden).toBe(false)
    expect(rows(counter)).toEqual(['15:00 1 adulte'])
    expect(counter.querySelector('ul.ds-list > li .ds-list__meta')?.textContent).toBe('à envoyer')
    expect(figures.hidden).toBe(true)
    counter.loading = false
    counter.view = { activities: [], entries: [...fixtureEntries] }
    expect(figures.hidden).toBe(false)
    expect(figure(counter, 'Total')).toBe('15')
  })

  it('while loading, deleting the only entry « à envoyer » moves the focus to the form, not to <body>', () => {
    const queue: QueuedEntryCommand[] = [
      { module: 'fest', action: 'RecordEntry', payload: { entryId: 'q-1', adults: 1, children: 0, recordedAt: NOW } },
    ]
    const { counter } = mount([], queue)
    counter.loading = true
    const remove = byLabel(counter, 'Supprimer la saisie de 15:00 (1 adulte)')
    remove.focus()
    remove.click()
    expect(counter.querySelector<HTMLElement>('section')!.hidden).toBe(true)
    expect(document.activeElement).toBe(byLabel(form(counter), 'Augmenter Adultes'))
  })

  it('re-reads the queue on refresh()', () => {
    const queue: QueuedEntryCommand[] = []
    const { counter } = mount(fixtureEntries, queue)
    queue.push({ module: 'fest', action: 'DeleteEntry', payload: { entryId: 'e-5' } })
    counter.refresh()
    expect(figure(counter, 'Total')).toBe('11')
  })

  it('« Modifier » opens prefilled steppers on the row; « Enregistrer » sends CorrectEntry', async () => {
    const { counter, send } = mount()
    byLabel(counter, 'Modifier la saisie de 14:32 (2 adultes, 1 enfant)').click()
    const row = counter.querySelector('ul.ds-list > li')!
    expect(row.querySelector('.ds-list__title')?.textContent).toBe('Saisie de 14:32 2 adultes, 1 enfant')
    expect(stepper(row, 'Adultes (saisie de 14:32)').value).toBe(2)
    expect(stepper(row, 'Enfants (saisie de 14:32)').value).toBe(1)
    press(row, 'Augmenter Enfants (saisie de 14:32)')
    byText(row, 'Enregistrer').click()
    expect(send).toHaveBeenCalledWith('CorrectEntry', { entryId: 'e-5', adults: 2, children: 2 })
    expect(counter.querySelector('ul.ds-list ds-stepper')).toBeNull()
    expect(document.activeElement).toBe(byLabel(counter, 'Modifier la saisie de 14:32 (2 adultes, 1 enfant)'))
    await flush()
  })

  it('keeps the row being edited across a new state, and « Annuler » closes it without sending', () => {
    const { counter, send } = mount()
    byLabel(counter, 'Modifier la saisie de 14:32 (2 adultes, 1 enfant)').click()
    const row = counter.querySelector('ul.ds-list > li')!
    press(row, 'Augmenter Adultes (saisie de 14:32)')
    counter.view = { activities: [], entries: [...fixtureEntries] }
    const again = counter.querySelector('ul.ds-list > li')!
    expect(stepper(again, 'Adultes (saisie de 14:32)').value).toBe(3)
    byText(again, 'Annuler').click()
    expect(send).not.toHaveBeenCalled()
    expect(rows(counter)[0]).toBe('14:32 2 adultes, 1 enfant')
  })

  it('keeps the row being edited, values and focus, when a newer entry pushes it out of the 3 latest', () => {
    const { counter, toast } = mount()
    byLabel(counter, 'Modifier la saisie de 13:15 (2 adultes, 2 enfants)').click()
    const row = [...counter.querySelectorAll('ul.ds-list > li')].find(li => li.querySelector('ds-stepper'))!
    press(row, 'Augmenter Adultes (saisie de 13:15)')
    counter.view = { activities: [], entries: [...fixtureEntries, { id: 'n-1', adults: 1, children: 0, recordedAt: at(14, 50) }] }
    expect(counter.querySelectorAll('ul.ds-list > li').length).toBe(4)
    expect(row.isConnected).toBe(true)
    expect(stepper(row, 'Adultes (saisie de 13:15)').value).toBe(3)
    expect(document.activeElement).toBe(byLabel(row, 'Augmenter Adultes (saisie de 13:15)'))
    expect(toast).not.toHaveBeenCalled()
  })

  it('closes the row being edited, and says so, when its entry is really gone', () => {
    const { counter, toast } = mount()
    byLabel(counter, 'Modifier la saisie de 13:15 (2 adultes, 2 enfants)').click()
    counter.view = { activities: [], entries: fixtureEntries.filter(e => e.id !== 'e-3') }
    expect(counter.querySelector('ul.ds-list ds-stepper')).toBeNull()
    expect(toast).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenCalledWith({ message: "Cette saisie n'existe plus.", waitForAction: true })
    expect(counter.querySelector('ul.ds-list')!.contains(document.activeElement)).toBe(true)
    counter.refresh()
    expect(toast).toHaveBeenCalledTimes(1)
  })

  it('a correction to nobody is aria-disabled', () => {
    const { counter, send } = mount()
    byLabel(counter, 'Modifier la saisie de 14:20 (3 adultes)').click()
    const row = [...counter.querySelectorAll('ul.ds-list > li')].find(li => li.querySelector('ds-stepper'))!
    press(row, 'Diminuer Adultes (saisie de 14:20)', 3)
    const save = byText(row, 'Enregistrer')
    expect(save.getAttribute('aria-disabled')).toBe('true')
    expect(row.textContent).toContain('Ajoute au moins une personne.')
    save.click()
    expect(send).not.toHaveBeenCalled()
  })

  it('a refused correction is told once, by the counter', async () => {
    const { counter, send, toast } = mount()
    send.mockRejectedValue(new Error('Entry not found: e-5'))
    byLabel(counter, 'Modifier la saisie de 14:32 (2 adultes, 1 enfant)').click()
    byText(counter.querySelector('ul.ds-list > li')!, 'Enregistrer').click()
    await flush()
    expect(toast).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenCalledWith({ message: "Cette saisie n'existe plus.", waitForAction: true })
  })

  it('leaves a refused RecordEntry to the page wiring (no toast from its promise)', async () => {
    const { counter, send, toast } = mount()
    send.mockRejectedValue(new Error('Entry recorded before the last reset'))
    validate(counter).click()
    await flush()
    expect(toast).toHaveBeenCalledTimes(1) // « Entrée enregistrée : 1 pers. » only
  })

  it('« Supprimer » hides the row at once; « Annuler » brings it back without sending', () => {
    const { counter, send, toast } = mount()
    byLabel(counter, 'Supprimer la saisie de 14:32 (2 adultes, 1 enfant)').click()
    expect(rows(counter)[0]).toBe('14:20 3 adultes')
    expect(figure(counter, 'Total')).toBe('11')
    const t = lastToast(toast)
    expect(t.message).toBe('Saisie supprimée')
    expect(t.actionLabel).toBe('Annuler')
    t.onAction!()
    t.onClose!('action')
    expect(send).not.toHaveBeenCalled()
    expect(rows(counter)[0]).toBe('14:32 2 adultes, 1 enfant')
    expect(figure(counter, 'Total')).toBe('14')
  })

  it('sends DeleteEntry when the deletion toast closes, or when the page is left', () => {
    const { counter, send, toast } = mount()
    byLabel(counter, 'Supprimer la saisie de 14:32 (2 adultes, 1 enfant)').click()
    lastToast(toast).onClose!('timeout')
    expect(send).toHaveBeenCalledWith('DeleteEntry', { entryId: 'e-5' })
    byLabel(counter, 'Supprimer la saisie de 14:20 (3 adultes)').click()
    window.dispatchEvent(new Event('pagehide'))
    expect(send).toHaveBeenLastCalledWith('DeleteEntry', { entryId: 'e-4' })
  })

  it('a refused deletion does not cancel the « Annuler » of the next one', async () => {
    const { counter, send } = mount()
    const toaster = document.createElement('ds-toaster')
    document.body.append(toaster)
    counter.toast = o => toaster.show(o)
    send.mockRejectedValue(new Error('boom'))
    byLabel(counter, 'Supprimer la saisie de 14:32 (2 adultes, 1 enfant)').click()
    byLabel(counter, 'Supprimer la saisie de 14:20 (3 adultes)').click()
    await flush()
    expect(send.mock.calls).toEqual([['DeleteEntry', { entryId: 'e-5' }]])
    expect(toaster.textContent).toContain('Saisie supprimée')
    byText(toaster, 'Annuler').click()
    expect(rows(counter).slice(0, 2)).toEqual(['14:32 2 adultes, 1 enfant', '14:20 3 adultes'])
    expect(send).toHaveBeenCalledTimes(1)
    expect(toaster.querySelector('.ds-toast__message')!.textContent).toBe('Saisie de 14:32 (2 adultes, 1 enfant) non supprimée : action impossible.')
  })

  describe('late messages wait behind an open « Annuler »', () => {
    function mountWithToaster() {
      const mounted = mount()
      const toaster = document.createElement('ds-toaster')
      document.body.append(toaster)
      mounted.counter.toast = o => toaster.show(o)
      return { ...mounted, toaster, message: () => toaster.querySelector('.ds-toast__message')?.textContent }
    }

    it('the entry being corrected is gone', () => {
      const { counter, send, toaster, message } = mountWithToaster()
      byLabel(counter, 'Modifier la saisie de 13:15 (2 adultes, 2 enfants)').click()
      byLabel(counter, 'Supprimer la saisie de 14:32 (2 adultes, 1 enfant)').click()
      counter.view = { activities: [], entries: fixtureEntries.filter(e => e.id !== 'e-3') }
      expect(message()).toBe('Saisie supprimée')
      expect(send).not.toHaveBeenCalled()
      byText(toaster, 'Annuler').click()
      expect(rows(counter)[0]).toBe('14:32 2 adultes, 1 enfant')
      expect(send).not.toHaveBeenCalled()
      expect(message()).toBe("Cette saisie n'existe plus.")
    })

    it('a correction is refused', async () => {
      const { counter, send, toaster, message } = mountWithToaster()
      send.mockRejectedValue(new Error('Entry not found: e-4'))
      byLabel(counter, 'Modifier la saisie de 14:20 (3 adultes)').click()
      byText(counter.querySelector('ul.ds-list')!, 'Enregistrer').click()
      byLabel(counter, 'Supprimer la saisie de 14:32 (2 adultes, 1 enfant)').click()
      await flush()
      expect(message()).toBe('Saisie supprimée')
      byText(toaster, 'Annuler').click()
      expect(rows(counter)[0]).toBe('14:32 2 adultes, 1 enfant')
      expect(send.mock.calls.map(c => c[0])).toEqual(['CorrectEntry'])
      expect(message()).toBe("Cette saisie n'existe plus.")
    })
  })

  it('−/+ targets are large (class and --target-large token)', () => {
    const { counter } = mount()
    const buttons = form(counter).querySelectorAll('.ds-stepper__button')
    expect(buttons.length).toBe(4)
    expect(readFileSync('src/design-system/components/stepper.css', 'utf8'))
      .toMatch(/\.ds-stepper__button\s*\{[^}]*min-width:\s*var\(--target-large\)[^}]*min-height:\s*var\(--target-large\)/)
  })

  it('renders no style attribute and has no axe violation, a row being edited', async () => {
    const { counter } = mount()
    byLabel(counter, 'Modifier la saisie de 14:32 (2 adultes, 1 enfant)').click()
    press(form(counter), 'Diminuer Adultes')
    expect(counter.querySelector('[style]')).toBeNull()
    const results = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(results.violations).toEqual([])
  }, 20_000)
})
