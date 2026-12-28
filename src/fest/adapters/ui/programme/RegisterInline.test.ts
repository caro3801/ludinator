import { afterEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import { nameForm, type NameFormOptions } from './RegisterInline'

function mount(options: Partial<NameFormOptions> = {}) {
  const onSubmit = vi.fn()
  const onClose = vi.fn()
  const form = nameForm({ submitLabel: 'Valider', closeLabel: 'Fermer', keepOpen: true, onSubmit, onClose, ...options })
  const main = document.createElement('main')
  main.append(form.root)
  document.body.append(main)
  return { form, onSubmit, onClose }
}

const button = (label: string) =>
  [...document.querySelectorAll('button')].find(b => b.textContent?.trim() === label)!
const type = (input: HTMLInputElement, value: string) => { input.value = value }
const submit = () => button('Valider').click()

afterEach(() => document.body.replaceChildren())

describe('nameForm', () => {
  it('leaves the homonym slot empty until a question is asked', () => {
    const { form } = mount({ duplicateOf: () => 'Léa' })
    const slot = form.root.querySelector('.ds-field')!.nextElementSibling!
    expect(slot.childNodes.length).toBe(0)
    type(form.input, 'Léa')
    submit()
    button('Annuler').click()
    expect(slot.childNodes.length).toBe(0)
  })

  it('stacks its content with the design-system gap', () => {
    const { form } = mount()
    expect(form.root.classList.contains('ds-stack')).toBe(true)
  })

  it('puts its buttons side by side in ds-actions', () => {
    const { form } = mount()
    expect([...form.root.querySelectorAll('.ds-actions > button')].map(b => b.textContent)).toEqual(['Valider', 'Fermer'])
    expect(form.root.querySelector('.ds-list__actions')).toBeNull()
  })

  it('limits the name to the length the server accepts', () => {
    const { form } = mount()
    expect(form.input.maxLength).toBe(100)
  })

  it('announces what onSubmit returns in a polite status region kept across names', () => {
    const { form } = mount({ onSubmit: (name: string) => `${name} ajouté·e` })
    const status = form.root.querySelector('[role="status"]')!
    expect(status.textContent).toBe('')
    type(form.input, 'Léa')
    submit()
    expect(status.textContent).toBe('Léa ajouté·e')
    type(form.input, 'Noé')
    submit()
    expect(form.root.querySelector('[role="status"]')).toBe(status)
    expect(status.textContent).toBe('Noé ajouté·e')
  })

  it('has a « Nom » field, « Valider » and « Fermer »', () => {
    const { form } = mount()
    expect(form.root.querySelector('label')!.textContent).toBe('Nom')
    expect(button('Valider')).toBeTruthy()
    expect(button('Fermer')).toBeTruthy()
    expect(form.input.value).toBe('')
  })

  it('submits the trimmed name, then empties the field and keeps the focus', () => {
    const { form, onSubmit } = mount()
    form.input.focus()
    type(form.input, '  Léa ')
    submit()
    expect(onSubmit).toHaveBeenCalledWith('Léa')
    expect(form.input.value).toBe('')
    expect(document.activeElement).toBe(form.input)
  })

  it('refuses an empty name with « Indique un nom. » under the field', () => {
    const { form, onSubmit } = mount()
    type(form.input, '   ')
    submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(form.root.querySelector('.ds-field__error')!.textContent).toBe('Indique un nom.')
    expect(form.input.getAttribute('aria-invalid')).toBe('true')
    type(form.input, 'Tom')
    submit()
    expect(form.root.querySelector('.ds-field__error')!.textContent).toBe('')
  })

  it('asks before sending a name already on the slot', () => {
    const { form, onSubmit } = mount({ duplicateOf: name => (name === 'lea' ? 'Léa' : null) })
    type(form.input, 'lea')
    submit()
    expect(onSubmit).not.toHaveBeenCalled()
    const question = form.root.querySelector('p.ds-notice__body')!
    expect(question.textContent).toBe("Léa est déjà inscrit·e sur ce créneau, l'inscrire quand même ?")
    expect(document.activeElement).toBe(question)
    button('Inscrire quand même').click()
    expect(onSubmit).toHaveBeenCalledWith('lea')
    expect(form.root.querySelector('p.ds-notice__body')).toBeNull()
    expect(form.input.value).toBe('')
    expect(document.activeElement).toBe(form.input)
  })

  it('brings the whole question into view, its answers included, not only the focused text', () => {
    const scrolled: Array<[Element, unknown]> = []
    Element.prototype.scrollIntoView = function (options) { scrolled.push([this, options]) } // none in jsdom
    try {
      const { form } = mount({ duplicateOf: () => 'Léa' })
      type(form.input, 'lea')
      submit()
      expect(scrolled).toEqual([[button('Inscrire quand même').closest('.ds-notice'), { block: 'nearest' }]])
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView
    }
  })

  it('« Annuler » on the question sends nothing and keeps the typed name', () => {
    const { form, onSubmit } = mount({ duplicateOf: () => 'Léa' })
    type(form.input, 'lea')
    submit()
    button('Annuler').click()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(form.root.querySelector('p.ds-notice__body')).toBeNull()
    expect(form.input.value).toBe('lea')
    expect(document.activeElement).toBe(form.input)
  })

  it('« Fermer » and Escape close', () => {
    const { form, onClose } = mount()
    button('Fermer').click()
    expect(onClose).toHaveBeenCalledTimes(1)
    form.input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('prefills and, when not kept open, does not empty the field', () => {
    const { form, onSubmit } = mount({ initial: 'Lea', submitLabel: 'Enregistrer', closeLabel: 'Annuler', keepOpen: false })
    expect(form.input.value).toBe('Lea')
    type(form.input, 'Léa')
    button('Enregistrer').click()
    expect(onSubmit).toHaveBeenCalledWith('Léa')
    expect(form.input.value).toBe('Léa')
  })

  it('has no style attribute and no axe violation, question open', async () => {
    const { form } = mount({ duplicateOf: () => 'Léa' })
    type(form.input, 'lea')
    submit()
    expect(document.querySelectorAll('[style]')).toHaveLength(0)
    const results = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
    expect(results.violations).toEqual([])
  }, 20_000) // axe over a whole screen can exceed the 5 s default under load
})
