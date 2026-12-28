import { describe, expect, it } from 'vitest'
import { el, field, fieldRow, parts, section } from './dom'

describe('field', () => {
  it('without a button: label, control, hint, error', () => {
    const { root, control } = field('Nom', el('input'), 'Un indice')
    expect([...root.children].map(c => c.className)).toEqual(['ds-field__label', 'ds-field__input', 'ds-field__hint', 'ds-field__error'])
    expect(control.parentElement).toBe(root)
  })

  it('removeHint takes the hint away, from the description of the control too', () => {
    const { root, control, removeHint } = field('Nom', el('input'), 'Un indice')
    removeHint()
    removeHint()
    expect(root.querySelector('.ds-field__hint')).toBeNull()
    expect(control.getAttribute('aria-describedby')).toBe(root.lastElementChild!.id)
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

it('section is named by its heading, above its content', () => {
  const heading = el('h3', undefined, 'Compte')
  const content = el('p')
  const node = section('compte', heading, content)
  expect(node.matches('section.ds-section')).toBe(true)
  expect([...node.children]).toEqual([heading, content])
  expect(node.getAttribute('aria-labelledby')).toBe('compte')
  expect(heading.id).toBe('compte')
})

it('fieldRow puts the control then its button in the design-system row', () => {
  const input = el('input')
  const button = el('button')
  const row = fieldRow(input, button)
  expect(row.outerHTML).toBe('<div class="ds-field__row"><input><button></button></div>')
})

it('parts sets short facts side by side, apart by the design-system gap; empty ones are left out', () => {
  const node = parts('ds-list__meta', 'Sam', '', undefined, 'Léa, Tom')
  expect(node.localName).toBe('span')
  expect(node.className).toBe('ds-list__meta ds-parts')
  expect([...node.children].map(c => c.textContent)).toEqual(['Sam', 'Léa, Tom'])
  // A space between them for the accessible name.
  expect(node.textContent).toBe('Sam Léa, Tom')
})
