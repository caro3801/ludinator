import type { FestivalDay } from '../../../../shared/edition/editionDays'
import { el, field } from '../../../../shared/ui/dom'

/** Every value is the text typed; '' on a limit means « none ». */
export interface ActivitySlotDraft {
  day: string
  startTime: string
  endTime: string
  max: string
  min: string
}

export type ActivitySlotField = keyof ActivitySlotDraft
/** One message per field at fault; a server refusal with no field of its own goes under Jour. */
export type ActivitySlotErrors = Partial<Record<ActivitySlotField, string>>

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/

/** The limit typed: null when empty, NaN when it is not a whole number of at least 1. */
export function parseLimit(raw: string): number | null {
  const text = raw.trim()
  if (text === '') return null
  const value = Number(text)
  return Number.isInteger(value) && value >= 1 ? value : Number.NaN
}

/** Checks a slot before it is sent: day, hours (HH:MM, end after start), limits (whole, ≥ 1, min ≤ max). */
export function validateActivitySlotDraft({ day, startTime, endTime, max, min }: ActivitySlotDraft): ActivitySlotErrors {
  const errors: ActivitySlotErrors = {}
  if (day.trim() === '') errors.day = 'Indique le jour.'
  if (startTime === '') errors.startTime = "Indique l'heure de début."
  else if (!HH_MM.test(startTime)) errors.startTime = 'Heure invalide.'
  if (endTime === '') errors.endTime = "Indique l'heure de fin."
  else if (!HH_MM.test(endTime)) errors.endTime = 'Heure invalide.'
  if (!errors.startTime && !errors.endTime && startTime >= endTime) {
    errors.endTime = "L'heure de fin doit suivre l'heure de début."
  }
  const maxValue = parseLimit(max)
  const minValue = parseLimit(min)
  if (Number.isNaN(maxValue)) errors.max = "Le maximum doit être un nombre entier d'au moins 1."
  if (Number.isNaN(minValue)) errors.min = "Le minimum doit être un nombre entier d'au moins 1."
  else if (minValue !== null && maxValue !== null && !Number.isNaN(maxValue) && minValue > maxValue) {
    errors.min = 'Le minimum doit être inférieur ou égal au maximum.'
  }
  return errors
}

interface Options {
  days: readonly FestivalDay[]
  draft: ActivitySlotDraft
  errors: ActivitySlotErrors
  submitLabel: 'Ajouter' | 'Enregistrer'
  /** Shown above the save button (e.g. people registered on the slot who will not be told). */
  warning?: string
  onSubmit(): void
  onCancel(): void
}

export interface ActivitySlotForm {
  root: HTMLElement
  /** Changes the text of the existing live regions (announced), and flags the fields at fault. */
  setErrors(errors: ActivitySlotErrors): void
  /** Focuses the first field at fault (Jour when none). */
  focusError(): void
  /** Changes the warning above the buttons in place (none when undefined). */
  setWarning(warning: string | undefined): void
  /** While the command is in flight the save button is `aria-disabled` and ignores clicks. */
  setSaving(saving: boolean): void
}

/** A select of the festival days; a day that is no longer one selects nothing. */
function dayControl(days: readonly FestivalDay[], draft: ActivitySlotDraft): HTMLSelectElement {
  const select = el('select')
  const names = days.map(d => d.name)
  const legacy = draft.day !== '' && !names.includes(draft.day)
  if (legacy) {
    const placeholder = el('option', undefined, 'Choisir un jour')
    placeholder.value = ''
    select.append(placeholder)
  }
  for (const name of names) {
    const option = el('option', undefined, name)
    option.value = name
    select.append(option)
  }
  if (!legacy && draft.day) select.value = draft.day
  draft.day = select.value
  return select
}

function input(type: 'time' | 'number', value: string): HTMLInputElement {
  const control = el('input')
  control.type = type
  if (type === 'number') { control.min = '1'; control.inputMode = 'numeric' }
  control.value = value
  return control
}

/** Jour, Début, Fin, Maximum, Minimum and their buttons; the draft is updated as the user types. */
export function activitySlotForm({ days, draft, errors, submitLabel, warning, onSubmit, onCancel }: Options): ActivitySlotForm {
  const fields = {
    day: field('Jour', dayControl(days, draft)),
    startTime: field('Début', input('time', draft.startTime)),
    endTime: field('Fin', input('time', draft.endTime)),
    max: field('Maximum (facultatif)', input('number', draft.max)),
    min: field('Minimum (facultatif)', input('number', draft.min)),
  }
  const dataKeys: Record<ActivitySlotField, string> = {
    day: 'slot-field:day', startTime: 'slot-field:start', endTime: 'slot-field:end', max: 'slot-field:max', min: 'slot-field:min',
  }
  const order: ActivitySlotField[] = ['day', 'startTime', 'endTime', 'max', 'min']
  for (const key of order) {
    const control = fields[key].control
    control.dataset.key = dataKeys[key]
    const sync = () => { draft[key] = control.value }
    control.addEventListener('input', sync)
    control.addEventListener('change', sync)
  }
  const setErrors = (next: ActivitySlotErrors) => { for (const key of order) fields[key].setError(next[key] ?? null) }
  let current = errors
  setErrors(current)

  const submit = el('button', 'ds-button ds-button--primary', submitLabel)
  submit.type = 'button'
  submit.dataset.key = 'slot-save'
  submit.addEventListener('click', () => { if (submit.getAttribute('aria-disabled') !== 'true') onSubmit() })
  const cancel = el('button', 'ds-button ds-button--ghost', 'Annuler')
  cancel.type = 'button'
  cancel.addEventListener('click', onCancel)
  const notice = el('div')
  let shownWarning: string | undefined
  const setWarning = (next: string | undefined) => {
    if (next === shownWarning) return
    shownWarning = next
    notice.replaceChildren(...(next ? [el('section', 'ds-notice ds-notice--warning', el('p', 'ds-notice__body', next))] : []))
  }
  setWarning(warning)
  return {
    root: el('div', 'ds-stack', ...order.map(k => fields[k].root), notice, el('div', 'ds-actions', submit, cancel)),
    setErrors: next => { current = next; setErrors(next) },
    focusError: () => fields[order.find(key => current[key]) ?? 'day'].control.focus(),
    setWarning,
    setSaving: saving => {
      if (saving) submit.setAttribute('aria-disabled', 'true')
      else submit.removeAttribute('aria-disabled')
    },
  }
}
