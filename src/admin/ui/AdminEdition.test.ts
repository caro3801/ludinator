import { afterEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './AdminEdition'
import '../../shell/adapters/ui/AppShell'
import type { AdminEdition } from './AdminEdition'
import { FakeSocket, fakeConnection } from '../../client/testing/fakeSocket'

const flush = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0))

function mount(editionDays: string[] = [], send = vi.fn().mockResolvedValue({})) {
  const notify = vi.fn()
  const view = document.createElement('admin-edition') as AdminEdition
  view.ws = { send }
  view.notify = notify
  view.editionDays = editionDays
  const main = document.createElement('main')
  main.append(view)
  document.body.append(main)
  return { view, send, notify }
}

function button(view: HTMLElement, label: string): HTMLButtonElement {
  const found = [...view.querySelectorAll('button')].find(b => b.textContent?.trim() === label)
  if (!found) throw new Error(`no button « ${label} »`)
  return found
}

function input(view: HTMLElement): HTMLInputElement {
  return view.querySelector<HTMLInputElement>('input[type="date"]')!
}

function errorText(view: HTMLElement): string {
  return view.querySelector('.ds-field__error')!.textContent ?? ''
}

const SATURDAY = 'samedi 4 juillet 2026'

async function removeSaturday(view: HTMLElement): Promise<void> {
  view.querySelector<HTMLButtonElement>(`button[aria-label="Retirer ${SATURDAY}"]`)!.click()
  await flush()
}

/** Removes the Saturday, then returns what the toast's « Annuler » runs. */
async function removeThenUndoAction(send: NonNullable<Parameters<typeof mount>[1]>) {
  const mounted = mount(['2026-07-04', '2026-07-05'], send)
  await removeSaturday(mounted.view)
  const action = mounted.notify.mock.calls[0]![1] as { label: string; run: () => void }
  return { ...mounted, action }
}

async function add(view: HTMLElement, iso: string): Promise<void> {
  input(view).value = iso
  button(view, 'Ajouter le jour').click()
  await flush()
}

afterEach(() => {
  document.body.replaceChildren()
  location.hash = ''
})

describe('AdminEdition', () => {
  it('shows the title, the edition label and an empty message', () => {
    const { view } = mount()
    expect(view.querySelector('h2')!.textContent).toBe('Édition')
    expect(view.textContent).toContain('Édition 2026')
    expect(view.textContent).toContain('Aucun jour configuré.')
  })

  it('puts « Ajouter le jour » on the row of the date input, the error under it', () => {
    const { view } = mount(['2026-07-04'])
    const row = view.querySelector('.ds-field > .ds-field__row')!
    expect([...row.children].map(c => c.tagName)).toEqual(['INPUT', 'BUTTON'])
    expect(row.nextElementSibling!.classList.contains('ds-field__error')).toBe(true)
    expect(view.querySelector('section.ds-section > h2 + .ds-stack > .ds-list')).not.toBeNull()
    expect(view.querySelector('label')!.textContent).toBe('Jour du festival')
  })

  it('lists the days sorted, with a Retirer button named after the day', () => {
    const { view } = mount(['2026-07-05', '2026-07-04'])
    const titles = [...view.querySelectorAll('.ds-list__title')].map(n => n.textContent)
    expect(titles).toEqual(['samedi 4 juillet 2026', 'dimanche 5 juillet 2026'])
    expect(view.querySelector('button[aria-label="Retirer samedi 4 juillet 2026"]')).toBeTruthy()
    expect(view.textContent).not.toContain('Aucun jour configuré.')
  })

  it('adds days one after the other with the full sorted list, toasts and clears the input', async () => {
    const { view, send, notify } = mount()
    await add(view, '2026-07-04')
    expect(send).toHaveBeenLastCalledWith('crew', 'SetEditionDays', { dates: ['2026-07-04'] })
    expect(notify).toHaveBeenCalledWith('Jours du festival enregistrés')
    expect(input(view).value).toBe('')
    view.editionDays = ['2026-07-04']
    await add(view, '2026-07-05')
    expect(send).toHaveBeenLastCalledWith('crew', 'SetEditionDays', { dates: ['2026-07-04', '2026-07-05'] })
  })

  it('says why nothing is added', async () => {
    const { view, send } = mount(['2026-07-04'])
    button(view, 'Ajouter le jour').click()
    expect(errorText(view)).toBe('Choisis une date.')
    expect(input(view).getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(input(view))
    button(view, 'Ajouter le jour').focus()
    await add(view, '2026-07-04')
    expect(errorText(view)).toBe('Ce jour est déjà dans la liste.')
    expect(input(view).getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(input(view))
    expect(send).not.toHaveBeenCalled()
  })

  it('removes a day by sending the list without it', async () => {
    const { view, send, notify } = mount(['2026-07-04', '2026-07-05'])
    ;(view.querySelector('button[aria-label="Retirer samedi 4 juillet 2026"]') as HTMLButtonElement).click()
    await flush()
    expect(send).toHaveBeenCalledWith('crew', 'SetEditionDays', { dates: ['2026-07-05'] })
    expect(notify).toHaveBeenCalledWith(`${SATURDAY} retiré`, { label: 'Annuler', run: expect.any(Function) })
  })

  it('a removed day can be put back', async () => {
    const send = vi.fn().mockResolvedValue({})
    const { view, notify, action } = await removeThenUndoAction(send)
    // The days moved on while the toast was open: the undo starts from them.
    view.editionDays = ['2026-07-05', '2026-07-06']
    action.run()
    await flush()
    expect(send).toHaveBeenLastCalledWith('crew', 'SetEditionDays', { dates: ['2026-07-04', '2026-07-05', '2026-07-06'] })
    expect(notify).toHaveBeenLastCalledWith(`${SATURDAY} remis`)
  })

  it('puts a day back only once when it is already listed again', async () => {
    const send = vi.fn().mockResolvedValue({})
    const { view, action } = await removeThenUndoAction(send)
    view.editionDays = ['2026-07-04', '2026-07-05']
    action.run()
    await flush()
    expect(send).toHaveBeenLastCalledWith('crew', 'SetEditionDays', { dates: ['2026-07-04', '2026-07-05'] })
  })

  it('says so when a removed day cannot be put back', async () => {
    const send = vi.fn().mockResolvedValueOnce({}).mockRejectedValue(new Error('connection-lost'))
    const { notify, action } = await removeThenUndoAction(send)
    action.run()
    await flush()
    expect(notify).toHaveBeenLastCalledWith(`${SATURDAY} n'a pas pu être remis.`)
    expect(notify).toHaveBeenCalledTimes(2)
  })

  it('leaves a forbidden undo to the shell', async () => {
    const send = vi.fn().mockResolvedValueOnce({}).mockRejectedValue(new Error('forbidden'))
    const { notify, action } = await removeThenUndoAction(send)
    action.run()
    await flush()
    expect(send).toHaveBeenCalledTimes(2)
    expect(notify).toHaveBeenCalledTimes(1)
  })

  it("offers « Annuler » on the shell's toast by default", async () => {
    const shell = document.createElement('app-shell')
    document.body.append(shell)
    const send = vi.fn().mockResolvedValue({})
    const view = document.createElement('admin-edition') as AdminEdition
    view.ws = { send }
    view.editionDays = ['2026-07-04', '2026-07-05']
    document.body.append(view)
    await removeSaturday(view)
    const toast = shell.querySelector('.ds-toast')!
    expect(toast.querySelector('.ds-toast__message')!.textContent).toBe(`${SATURDAY} retiré`)
    view.editionDays = ['2026-07-05']
    button(shell, 'Annuler').click()
    await flush()
    expect(send).toHaveBeenLastCalledWith('crew', 'SetEditionDays', { dates: ['2026-07-04', '2026-07-05'] })
    expect(shell.querySelector('.ds-toast__message')!.textContent).toBe(`${SATURDAY} remis`)
  })

  it('shows a refusal under the field and keeps the value', async () => {
    const send = vi.fn().mockRejectedValue(new Error('Deux jours portent le même nom'))
    const { view, notify } = mount(['2026-07-04'], send)
    await add(view, '2026-07-11')
    const error = view.querySelector('.ds-field__error')!
    expect(error.textContent).toContain('Deux jours portent le même nom')
    expect(error.getAttribute('aria-live')).toBe('polite')
    expect(input(view).getAttribute('aria-invalid')).toBe('true')
    expect(input(view).value).toBe('2026-07-11')
    expect(notify).not.toHaveBeenCalled()
  })

  it('shows a refused removal (day still holding slots) verbatim, keeps the day listed and does not toast', async () => {
    const message = "Ce jour a encore 2 créneaux : supprime-les ou déplace-les d'abord."
    const send = vi.fn().mockRejectedValue(new Error(message))
    const { view, notify } = mount(['2026-07-04', '2026-07-05'], send)
    ;(view.querySelector('button[aria-label="Retirer samedi 4 juillet 2026"]') as HTMLButtonElement).click()
    await flush()
    expect(view.querySelector('.ds-field__error')!.textContent).toContain(message)
    expect(view.querySelector('button[aria-label="Retirer samedi 4 juillet 2026"]')).not.toBeNull()
    expect(notify).not.toHaveBeenCalled()
  })

  it('never shows forbidden in the field', async () => {
    const send = vi.fn().mockRejectedValue(new Error('forbidden'))
    const { view } = mount([], send)
    await add(view, '2026-07-04')
    expect(view.querySelector('.ds-field__error')!.textContent).toBe('')
    expect(input(view).hasAttribute('aria-invalid')).toBe(false)
  })

  it('keeps the typed value when the state changes', () => {
    const { view } = mount()
    input(view).value = '2026-07-11'
    view.editionDays = ['2026-07-04']
    expect(input(view).value).toBe('2026-07-11')
  })

  it('focuses the title when the page loads on #edition', () => {
    location.hash = '#edition'
    const { view } = mount()
    expect(document.activeElement).toBe(view.querySelector('h2'))
  })

  it('focuses the title on hashchange', () => {
    const { view } = mount()
    expect(document.activeElement).not.toBe(view.querySelector('h2'))
    location.hash = '#edition'
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    expect(document.activeElement).toBe(view.querySelector('h2'))
  })

  it('has no axe violation and no style attribute', async () => {
    const { view } = mount(['2026-07-04'])
    const results = await axe.run(view.parentElement!)
    expect(results.violations).toEqual([])
    expect(view.querySelector('[style]')).toBeNull()
  })

  it('a day added while the replay of the offline queue is cut shows no error, then « saved » once it passes (real WsClient)', async () => {
    vi.stubGlobal('WebSocket', FakeSocket)
    vi.useFakeTimers()
    try {
      const { client, reconnect } = fakeConnection()
      const { view, notify } = mount([], vi.fn())
      view.ws = client
      input(view).value = '2026-07-04'
      button(view, 'Ajouter le jour').click()
      const ws = await reconnect()
      expect(ws.commands().map(c => c.action)).toEqual(['SetEditionDays'])
      ws.drop()
      await vi.advanceTimersByTimeAsync(0)
      expect(input(view).getAttribute('aria-invalid')).toBeNull()
      expect(notify).not.toHaveBeenCalled()

      const ws2 = await reconnect()
      ws2.receive({ id: ws2.commands()[0].id, ok: true })
      await vi.advanceTimersByTimeAsync(0)
      expect(input(view).getAttribute('aria-invalid')).toBeNull()
      expect(notify).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
      vi.unstubAllGlobals()
      localStorage.clear()
    }
  })
})
