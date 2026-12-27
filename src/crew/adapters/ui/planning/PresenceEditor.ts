import type { FestivalDay } from '../../../../shared/edition/editionDays'
import type { Presence } from '../../../domain/model/Presence'
import { capitalize } from '../../../application/planning/format'
import '../../../../design-system/components/DsSegmented'
import { el, field, type Field } from '../../../../shared/ui/dom'

const CHOICES: ReadonlyArray<[Presence['kind'], string]> = [
  ['absent', 'Absent'], ['allDay', 'Toute la journée'], ['range', 'De… à…'],
]
const END_BEFORE_START = "L'heure de fin doit suivre l'heure de début."

let nextEditorId = 0

interface Draft { from: string; to: string }

/**
 * One row per festival day, under its name: a segmented choice (absent / all day / range) and, for a range, two time
 * fields. A pure UI component: `onChange(day, presence)` is called for every valid change.
 * Choosing « De… à… » keeps the time fields open (a draft) until the range is complete and valid.
 */
export class PresenceEditor extends HTMLElement {
  onChange: (day: string, presence: Presence) => void = () => {}

  private readonly idPrefix = `presence-${nextEditorId++}`
  private currentDays: readonly FestivalDay[] = []
  private current: Readonly<Record<string, Presence>> = {}
  private readonly drafts = new Map<string, Draft>()
  private readonly errors = new Map<string, string>()

  set days(days: readonly FestivalDay[]) {
    this.currentDays = days
    this.render()
  }

  set presences(presences: Readonly<Record<string, Presence>>) {
    this.current = presences
    // A saved range replaces its draft.
    for (const day of [...this.drafts.keys()]) {
      if (this.stored(day).kind === 'range' && this.draftMatchesStored(day)) this.drafts.delete(day)
    }
    this.render()
  }

  /** Forgets every unsaved draft and error (the editor is reused for another volunteer). */
  reset(): void {
    this.drafts.clear()
    this.errors.clear()
    this.current = {}
  }

  connectedCallback(): void {
    this.classList.add('ds-stack')
    this.render()
  }

  private stored(day: string): Presence {
    return Object.hasOwn(this.current, day) ? this.current[day]! : { kind: 'allDay' }
  }

  private draftMatchesStored(day: string): boolean {
    const stored = this.stored(day)
    const draft = this.drafts.get(day)
    return stored.kind === 'range' && draft !== undefined && stored.from === draft.from && stored.to === draft.to
  }

  private modeOf(day: string): Presence['kind'] {
    return this.drafts.has(day) ? 'range' : this.stored(day).kind
  }

  private render(): void {
    if (!this.isConnected) return
    const active = document.activeElement
    const focusKey = active instanceof HTMLElement && this.contains(active) ? active.dataset.key : undefined
    this.replaceChildren(...this.currentDays.map((d, i) => this.row(d.name, `${this.idPrefix}-${i}`)))
    if (focusKey) [...this.querySelectorAll<HTMLElement>('[data-key]')].find(e => e.dataset.key === focusKey)?.focus()
  }

  private row(day: string, titleId: string): HTMLElement {
    const label = capitalize(day)
    const seg = el('ds-segmented', undefined, ...CHOICES.map(([value, text]) => {
      const b = el('button', undefined, text)
      b.value = value
      b.dataset.key = `presence:${day}:${value}`
      return b
    }))
    seg.setAttribute('label', label)
    seg.setAttribute('value', this.modeOf(day))
    seg.addEventListener('change', e => {
      e.stopPropagation()
      this.choose(day, (e as CustomEvent<{ value: Presence['kind'] }>).detail.value)
    })
    const title = el('p', 'ds-field__label', label)
    title.id = titleId
    const children: HTMLElement[] = [title, seg]
    if (this.modeOf(day) === 'range') children.push(this.rangeFields(day))
    const group = el('div', 'ds-stack ds-stack--tight', ...children)
    group.setAttribute('role', 'group')
    group.setAttribute('aria-labelledby', titleId)
    return group
  }

  private rangeFields(day: string): HTMLElement {
    const stored = this.stored(day)
    const draft = this.drafts.get(day) ?? (stored.kind === 'range' ? { from: stored.from, to: stored.to } : { from: '', to: '' })
    const time = (value: string, key: string): HTMLInputElement => {
      const input = el('input')
      input.type = 'time'
      input.value = value
      input.dataset.key = `presence:${day}:${key}`
      return input
    }
    const from: Field<HTMLInputElement> = field('De', time(draft.from, 'from'))
    const to: Field<HTMLInputElement> = field('À', time(draft.to, 'to'))
    const error = this.errors.get(day)
    if (error) to.setError(error)
    const commit = () => this.commitRange(day, from.control.value, to.control.value, to)
    for (const control of [from.control, to.control]) control.addEventListener('change', commit)
    return el('div', 'ds-stack', from.root, to.root)
  }

  private choose(day: string, kind: Presence['kind']): void {
    this.errors.delete(day)
    if (kind === 'range') {
      const stored = this.stored(day)
      this.drafts.set(day, stored.kind === 'range' ? { from: stored.from, to: stored.to } : { from: '', to: '' })
      this.render()
      return
    }
    this.drafts.delete(day)
    this.current = { ...this.current, [day]: { kind } } // optimistic until the next projected state
    this.render()
    this.onChange(day, { kind })
  }

  private commitRange(day: string, from: string, to: string, target: Field): void {
    this.drafts.set(day, { from, to })
    if (from === '' || to === '') return target.setError(null)
    if (to <= from) {
      this.errors.set(day, END_BEFORE_START)
      return target.setError(END_BEFORE_START)
    }
    this.errors.delete(day)
    target.setError(null)
    const stored = this.stored(day)
    if (stored.kind === 'range' && stored.from === from && stored.to === to) { this.drafts.delete(day); return }
    this.onChange(day, { kind: 'range', from, to })
  }
}

if (!customElements.get('presence-editor')) customElements.define('presence-editor', PresenceEditor)

declare global {
  interface HTMLElementTagNameMap {
    'presence-editor': PresenceEditor
  }
}
