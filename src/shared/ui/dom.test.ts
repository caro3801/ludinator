import { describe, expect, it } from 'vitest'
import { el, field, fieldRow } from './dom'

describe('field', () => {
  it('without a button: label, control, hint, error', () => {
    const { root, control } = field('Nom', el('input'), 'Un indice')
    expect([...root.children].map(c => c.className)).toEqual(['ds-field__label', 'ds-field__input', 'ds-field__hint', 'ds-field__error'])
    expect(control.parentElement).toBe(root)
  })

  it('with a button: both on one row, between the label and the hint and error', () => {
    const button = el('button', 'ds-button', 'Ajouter')
    const { root, control, setError } = field('Nom', el('input'), 'Un indice', button)
    expect([...root.children].map(c => c.className)).toEqual(['ds-field__label', 'ds-field__row', 'ds-field__hint', 'ds-field__error'])
    expect([...root.children[1]!.children]).toEqual([control, button])
    setError('Indique un nom.')
    expect(root.lastElementChild!.textContent).toBe('Indique un nom.')
    expect(control.getAttribute('aria-describedby')).toContain(root.lastElementChild!.id)
  })
})

it('fieldRow puts the control then its button in the design-system row', () => {
  const input = el('input')
  const button = el('button')
  const row = fieldRow(input, button)
  expect(row.outerHTML).toBe('<div class="ds-field__row"><input><button></button></div>')
})
