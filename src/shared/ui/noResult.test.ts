import { expect, it, vi } from 'vitest'
import { CLEAR_FILTERS, noResult } from './noResult'

it('noResult says that nothing matches, above a button that asks to clear what hides everything', () => {
  const block = noResult('Rien ne correspond.', 'Effacer la recherche')
  expect(block.className).toBe('ds-stack')
  expect(block.querySelector('p')!.textContent).toBe('Rien ne correspond.')
  const clear = block.querySelector('button')!
  expect([clear.type, clear.className, clear.textContent]).toEqual(['button', 'ds-button ds-button--secondary', 'Effacer la recherche'])
  expect(clear.dataset.key).toBe(CLEAR_FILTERS) // the focus comes back to it after a new state
  const parent = document.createElement('div')
  parent.append(block)
  const asked = vi.fn()
  parent.addEventListener(CLEAR_FILTERS, asked)
  clear.click()
  expect(asked).toHaveBeenCalledTimes(1)
})
