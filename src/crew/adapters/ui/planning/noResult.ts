import { ALL_FILLED } from '../../../application/planning/counts'
import { el } from '../../../../shared/ui/dom'

/** Asks the screen to clear what hides everything; no detail, it knows which view is shown. */
export const CLEAR_FILTERS = 'clear-filters'

/** The filters or the search hide every row: says so, with the button that clears them. */
export function noResult(text: string, clearLabel: string): HTMLElement {
  const clear = el('button', 'ds-button ds-button--secondary', clearLabel)
  clear.type = 'button'
  clear.dataset.key = CLEAR_FILTERS
  clear.addEventListener('click', () => clear.dispatchEvent(new CustomEvent(CLEAR_FILTERS, { bubbles: true })))
  return el('div', 'ds-stack', el('p', undefined, text), clear)
}

/** « À compléter » alone hides every slot because none is left to fill: clearing it is all there is to do. */
export function allFilled(showAllLabel: string): HTMLElement {
  return noResult(ALL_FILLED, showAllLabel)
}
