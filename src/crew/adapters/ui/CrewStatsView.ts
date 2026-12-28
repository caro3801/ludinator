import type { CrewView } from '../../application/planning/CrewView'
import { formatHours } from '../../application/planning/format'
import { postFill, volunteerHours } from '../../application/planning/stats'
import { el, section } from '../../../shared/ui/dom'

/** « Statistiques »: hours per volunteer and how many slots of each post are complete. */
export class CrewStatsView extends HTMLElement {
  private currentView: CrewView | null = null

  set view(view: CrewView) {
    this.currentView = view
    this.render()
  }

  connectedCallback(): void {
    this.classList.add('ds-sections')
    this.render()
  }

  private render(): void {
    if (!this.isConnected || !this.currentView) return
    const view = this.currentView
    const hours = volunteerHours(view).map((row) => el('li', undefined,
      el('div', 'ds-list__item', el('span', 'ds-list__title', row.name), el('span', 'ds-list__meta', formatHours(row.hours)))))
    const fill = postFill(view).map((row) => {
      const status = document.createElement('ds-status')
      status.setAttribute('tone', row.total > 0 && row.complete === row.total ? 'success' : 'warning')
      status.append(el('span', undefined, `${row.complete} / ${row.total} créneaux complets`))
      return el('li', undefined, el('div', 'ds-list__item', el('span', 'ds-list__title', row.name), status))
    })
    this.replaceChildren(
      section('crew-stats-hours', el('h2', undefined, 'Heures par bénévole'), el('ul', 'ds-list', ...hours)),
      section('crew-stats-fill', el('h2', undefined, 'Remplissage des postes'), el('ul', 'ds-list', ...fill)))
  }
}

if (!customElements.get('crew-stats-view')) customElements.define('crew-stats-view', CrewStatsView)

declare global {
  interface HTMLElementTagNameMap {
    'crew-stats-view': CrewStatsView
  }
}
