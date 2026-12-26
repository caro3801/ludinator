import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './BulkAddVolunteers'
import type { BulkAddVolunteers } from './BulkAddVolunteers'

const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))

function mount(send = vi.fn().mockResolvedValue({}), existing: string[] = []) {
  const panel = document.createElement('bulk-add-volunteers') as BulkAddVolunteers
  panel.send = send
  const toast = vi.fn()
  panel.toast = toast
  panel.existingNames = existing
  const main = document.createElement('main')
  main.append(panel)
  document.body.append(main)
  return { panel, send, toast }
}

const area = (p: ParentNode) => p.querySelector('textarea')!
const status = (p: ParentNode) => p.querySelector('[role="status"]')!
const submit = (p: ParentNode) =>
  [...p.querySelectorAll('button')].find(b => b.textContent?.startsWith('Ajouter'))!

function paste(p: ParentNode, text: string) {
  area(p).value = text
  area(p).dispatchEvent(new Event('input', { bubbles: true }))
}

afterEach(() => document.body.replaceChildren())

describe('BulkAddVolunteers', () => {
  it('stacks its content with the design-system gap', () => {
    expect(mount().panel.classList.contains('ds-stack')).toBe(true)
  })

  it('has a labelled textarea, a permanent status and a disabled button when empty', () => {
    const { panel } = mount()
    const label = panel.querySelector('label')!
    expect(label.textContent).toBe('Un nom par ligne')
    expect(area(panel).id).toBe(label.htmlFor)
    expect(area(panel).classList.contains('ds-field__input')).toBe(true)
    expect(status(panel).textContent).toBe('Rien à ajouter')
    expect(submit(panel).textContent).toBe('Ajouter 0 bénévole')
    expect((submit(panel) as HTMLButtonElement).disabled).toBe(true)
  })

  it('previews the summary on input and labels the button (spec example)', () => {
    const { panel } = mount()
    const live = status(panel)
    paste(panel, 'Léa\n\n  léa \nTom')
    expect(status(panel)).toBe(live)
    expect(live.textContent).toBe('2 nouveaux, 1 déjà présent, 1 ligne vide')
    expect(submit(panel).textContent).toBe('Ajouter 2 bénévoles')
    paste(panel, 'Léa')
    expect(submit(panel).textContent).toBe('Ajouter 1 bénévole')
  })

  it('counts existing volunteers as duplicates', () => {
    const { panel } = mount(undefined, ['Léa'])
    paste(panel, 'léa\nTom')
    expect(status(panel).textContent).toBe('1 nouveau, 1 déjà présent')
  })

  it('leaves an unchanged preview alone when a state arrives: nothing to announce again', () => {
    const { panel } = mount()
    paste(panel, 'Léa\nTom')
    const update = vi.spyOn(status(panel), 'replaceChildren')
    panel.existingNames = ['Ana']
    expect(update).not.toHaveBeenCalled()
    panel.existingNames = ['Ana', 'Tom']
    expect(status(panel).textContent).toBe('1 nouveau, 1 déjà présent')
  })

  it('sends one CreateVolunteer per name, in order, then clears and toasts', async () => {
    const { panel, send, toast } = mount()
    paste(panel, 'Léa\n\n  léa \nTom')
    ;(submit(panel) as HTMLButtonElement).click()
    await flush()
    expect(send.mock.calls).toEqual([['CreateVolunteer', { name: 'Léa' }], ['CreateVolunteer', { name: 'Tom' }]])
    expect(area(panel).value).toBe('')
    expect(toast).toHaveBeenCalledWith({ message: '2 bénévoles ajouté·es' })
    expect(status(panel).textContent).toBe('Rien à ajouter')
  })

  it('toasts « 1 bénévole ajouté·e » for one name', async () => {
    const { panel, toast } = mount()
    paste(panel, 'Léa')
    ;(submit(panel) as HTMLButtonElement).click()
    await flush()
    expect(toast).toHaveBeenCalledWith({ message: '1 bénévole ajouté·e' })
  })

  it('awaits each command before sending the next', async () => {
    let release!: () => void
    const send = vi.fn()
      .mockImplementationOnce(() => new Promise<void>(r => { release = r }))
      .mockResolvedValue({})
    const { panel } = mount(send)
    paste(panel, 'A\nB')
    ;(submit(panel) as HTMLButtonElement).click()
    await flush()
    expect(send).toHaveBeenCalledTimes(1)
    release()
    await flush()
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('stops at the first failure: failed and unsent names stay, toast K sur N', async () => {
    const send = vi.fn()
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('Un bénévole avec le nom "X" existe déjà.'))
    const { panel, toast } = mount(send)
    paste(panel, 'A\nB\nC')
    ;(submit(panel) as HTMLButtonElement).click()
    await flush()
    expect(send).toHaveBeenCalledTimes(2)
    expect(area(panel).value).toBe('B\nC')
    expect(toast).toHaveBeenCalledWith({ message: '1 sur 3 ajouté·es' })
    expect(panel.querySelector('.ds-field__error')!.textContent).toContain('Un bénévole avec le nom "X" existe déjà.')
    expect(status(panel).textContent).toBe('2 nouveaux')
  })

  describe('names over 100 characters', () => {
    const LONG = 'a'.repeat(101)
    const TOO_LONG = 'Nom trop long (100 caractères maximum).'
    const lines = (p: ParentNode) => [...status(p).childNodes].filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.textContent)

    it('the preview flags each line over 100 characters, on its own line', () => {
      const { panel } = mount()
      const live = status(panel)
      paste(panel, `Léa\n${LONG}\nTom\n${LONG}b`)
      expect(status(panel)).toBe(live)
      expect(lines(panel)).toEqual(['2 nouveaux, 2 noms trop longs.', `Ligne 2 : ${TOO_LONG}`, `Ligne 4 : ${TOO_LONG}`])
      expect(live.querySelectorAll('br')).toHaveLength(2)
      expect(submit(panel).textContent).toBe('Ajouter 2 bénévoles')
    })

    it('a list of only too-long names has nothing to send', () => {
      const { panel } = mount()
      paste(panel, LONG)
      expect(lines(panel)).toEqual(['1 nom trop long.', `Ligne 1 : ${TOO_LONG}`])
      expect((submit(panel) as HTMLButtonElement).disabled).toBe(true)
    })

    it('never sends them and keeps them in the textarea to be shortened', async () => {
      const { panel, send, toast } = mount()
      paste(panel, `Léa\n${LONG}\nTom`)
      ;(submit(panel) as HTMLButtonElement).click()
      await flush()
      expect(send.mock.calls).toEqual([['CreateVolunteer', { name: 'Léa' }], ['CreateVolunteer', { name: 'Tom' }]])
      expect(area(panel).value).toBe(LONG)
      expect(toast).toHaveBeenCalledWith({ message: '2 bénévoles ajouté·es' })
      expect(lines(panel)).toEqual(['1 nom trop long.', `Ligne 1 : ${TOO_LONG}`])
    })

    it('after a refusal, the unsent names and the too-long ones stay', async () => {
      const send = vi.fn().mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('Un bénévole avec le nom "B" existe déjà.'))
      const { panel } = mount(send)
      paste(panel, `A\n${LONG}\nB\nC`)
      ;(submit(panel) as HTMLButtonElement).click()
      await flush()
      expect(send).toHaveBeenCalledTimes(2)
      expect(area(panel).value).toBe(`B\nC\n${LONG}`)
    })
  })

  it('does not show forbidden in the field', async () => {
    const { panel } = mount(vi.fn().mockRejectedValue(new Error('forbidden')))
    paste(panel, 'A')
    ;(submit(panel) as HTMLButtonElement).click()
    await flush()
    expect(panel.querySelector('.ds-field__error')!.textContent).toBe('')
  })

  it('focuses the textarea on focusInput()', () => {
    const { panel } = mount()
    panel.focusInput()
    expect(document.activeElement).toBe(area(panel))
  })

  describe('a11y', () => {
    beforeAll(() => { axe.configure({ rules: [{ id: 'color-contrast', enabled: false }] }) })

    it('has no axe violation, no style attribute, no Bootstrap class', async () => {
      const { panel } = mount()
      paste(panel, 'Léa\nTom')
      const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
      expect(res.violations).toEqual([])
      expect(panel.querySelectorAll('[style]')).toHaveLength(0)
      for (const cls of ['btn', 'form-control']) expect(panel.querySelector(`.${cls}`)).toBeNull()
    })
  })
})
