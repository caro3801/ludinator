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
    expect(toast).toHaveBeenCalledWith({ message: '2 bénévoles ajouté·es', waitForAction: true })
    expect(status(panel).textContent).toBe('Rien à ajouter')
  })

  it('toasts « 1 bénévole ajouté·e » for one name', async () => {
    const { panel, toast } = mount()
    paste(panel, 'Léa')
    ;(submit(panel) as HTMLButtonElement).click()
    await flush()
    expect(toast).toHaveBeenCalledWith({ message: '1 bénévole ajouté·e', waitForAction: true })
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
    expect(toast).toHaveBeenCalledWith({ message: '1 sur 3 ajouté·es', waitForAction: true })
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
      expect(toast).toHaveBeenCalledWith({ message: '2 bénévoles ajouté·es', waitForAction: true })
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

  describe('while the list is being sent', () => {
    /** Sends the text; `end` settles every command (`refused`: the names refused). */
    function sending(text: string, refused: string[] = []) {
      let release!: () => void
      const gate = new Promise<void>(resolve => { release = resolve })
      const send = vi.fn((_action: string, payload: unknown) => gate.then(() => {
        if (refused.includes((payload as { name: string }).name)) throw new Error('Un bénévole avec le nom "X" existe déjà.')
        return {}
      }))
      const { panel } = mount(send)
      paste(panel, text)
      const submitButton = submit(panel) as HTMLButtonElement
      submitButton.focus()
      submitButton.click()
      return { panel, end: async () => { release(); await flush() } }
    }

    it('gives the focus back to the textarea when it is still here, or lost', async () => {
      for (const lost of [false, true]) {
        const { panel, end } = sending('Léa\nTom')
        // A browser drops the focus of a button that gets disabled.
        if (lost) (document.activeElement as HTMLElement).blur()
        await end()
        expect(document.activeElement).toBe(area(panel))
        document.body.replaceChildren()
      }
    })

    it('leaves the focus where the person went meanwhile', async () => {
      const { end } = sending('Léa\nTom')
      const elsewhere = document.body.appendChild(document.createElement('input'))
      elsewhere.focus()
      await end()
      expect(document.activeElement).toBe(elsewhere)
    })

    it('keeps the names typed meanwhile, without those just added', async () => {
      const { panel, end } = sending('Léa\n\nléa\nTom')
      paste(panel, 'Léa\n\nléa\nTom\nAna\nZo')
      area(panel).setSelectionRange(area(panel).value.length - 3, area(panel).value.length - 3) // after « Ana »
      await end()
      expect(area(panel).value).toBe('Ana\nZo')
      expect(area(panel).selectionStart).toBe(3)
      expect(submit(panel).textContent).toBe('Ajouter 2 bénévoles')
    })

    it('keeps a new list typed over the one being sent', async () => {
      const { panel, end } = sending('Léa\nTom')
      paste(panel, 'Ana')
      await end()
      expect(area(panel).value).toBe('Ana')
    })

    it('after a refusal, keeps the names not added as they were corrected, and those typed meanwhile', async () => {
      const long = 'a'.repeat(101)
      const { panel, end } = sending(`Léa\n${long}\nTom\nMax`, ['Tom'])
      paste(panel, `Léa\n${long}\nTom\nMaxime\nAna`)
      await end()
      expect(area(panel).value).toBe(`${long}\nTom\nMaxime\nAna`)
    })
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
