import { ALL_FILLED } from '../../../application/planning/counts'
import { noResult } from '../../../../shared/ui/noResult'

export { CLEAR_FILTERS, noResult } from '../../../../shared/ui/noResult'

/** « À compléter » alone hides every slot because none is left to fill: clearing it is all there is to do. */
export function allFilled(showAllLabel: string): HTMLElement {
  return noResult(ALL_FILLED, showAllLabel)
}
