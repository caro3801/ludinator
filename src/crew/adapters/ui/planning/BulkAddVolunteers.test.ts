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

  it('sends one CreateVolunteer per name, in order, then clears and toasts', async () => {
    const { panel, send, toast } = mount()
    paste(panel, 'Léa\n\n  léa \nTom')
    ;(submit(panel) as HTMLButtonElement).click()
    await flush()
    expect(send.mock.calls).toEqual([['CreateVolunteer', { name: 'Léa' }], ['CreateVolunteer', { name: 'Tom' }]])
    expect(area(panel).value).toBe('')
    expect(toast).toHaveBeenCalledWith({ message: '2 bénévoles ajoutés' })
    expect(status(panel).textContent).toBe('Rien à ajouter')
  })

  it('toasts « 1 bénévole ajouté » for one name', async () => {
    const { panel, toast } = mount()
    paste(panel, 'Léa')
    ;(submit(panel) as HTMLButtonElement).click()
    await flush()
    expect(toast).toHaveBeenCalledWith({ message: '1 bénévole ajouté' })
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
    expect(toast).toHaveBeenCalledWith({ message: '1 sur 3 ajoutés' })
    expect(panel.querySelector('.ds-field__error')!.textContent).toContain('Un bénévole avec le nom "X" existe déjà.')
    expect(status(panel).textContent).toBe('2 nouveaux')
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
