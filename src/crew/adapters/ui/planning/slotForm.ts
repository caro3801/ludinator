import type { FestivalDay } from '../../../../shared/edition/editionDays'
import { el, field } from '../../../../shared/ui/dom'

export interface SlotDraft { day: string; startTime: string; endTime: string }

export type SlotField = keyof SlotDraft
/** One message per field at fault; a server refusal with no field of its own goes under Jour. */
export type SlotErrors = Partial<Record<SlotField, string>>

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/

/** Checks a slot before it is sent: required day and hours, HH:MM, end after start. */
export function validateSlotDraft({ day, startTime, endTime }: SlotDraft): SlotErrors {
  const errors: SlotErrors = {}
  if (day.trim() === '') errors.day = 'Indique le jour.'
  if (startTime === '') errors.startTime = "Indique l'heure de début."
  else if (!HH_MM.test(startTime)) errors.startTime = 'Heure invalide.'
  if (endTime === '') errors.endTime = "Indique l'heure de fin."
  else if (!HH_MM.test(endTime)) errors.endTime = 'Heure invalide.'
  if (!errors.startTime && !errors.endTime && startTime >= endTime) {
    errors.endTime = "L'heure de fin doit suivre l'heure de début."
  }
  return errors
}

interface Options {
  days: readonly FestivalDay[]
  draft: SlotDraft
  errors: SlotErrors
  submitLabel: 'Ajouter' | 'Enregistrer'
  onSubmit(): void
  onCancel(): void
}

/** Always a select of the festival days; a new slot starts on the first day, a legacy slot on another day selects nothing. */
function dayControl(days: readonly FestivalDay[], draft: SlotDraft): HTMLSelectElement {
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

function timeControl(value: string): HTMLInputElement {
  const input = el('input')
  input.type = 'time'
  input.value = value
  return input
}

/** Three fields (Jour, Début, Fin) and their buttons; the draft is updated as the user types. */
export interface SlotForm {
  root: HTMLElement
  /** Changes the text of the existing live regions (announced), and flags the fields at fault. */
  setErrors(errors: SlotErrors): void
  /** Focuses the first field at fault (Jour when none). */
  focusError(): void
}

export function slotForm({ days, draft, errors, submitLabel, onSubmit, onCancel }: Options): SlotForm {
  const jour = field('Jour', dayControl(days, draft))
  const debut = field('Début', timeControl(draft.startTime))
  const fin = field('Fin', timeControl(draft.endTime))
  const bind = (control: HTMLInputElement | HTMLSelectElement, key: keyof SlotDraft, dataKey: string) => {
    control.dataset.key = dataKey
    const sync = () => { draft[key] = control.value }
    control.addEventListener('input', sync)
    control.addEventListener('change', sync)
  }
  bind(jour.control, 'day', 'slot-field:day')
  bind(debut.control, 'startTime', 'slot-field:start')
  bind(fin.control, 'endTime', 'slot-field:end')
  const fields = { day: jour, startTime: debut, endTime: fin }
  const order: SlotField[] = ['day', 'startTime', 'endTime']
  const setErrors = (next: SlotErrors) => { for (const key of order) fields[key].setError(next[key] ?? null) }
  let current = errors
  setErrors(current)

  const submit = el('button', 'ds-button ds-button--primary', submitLabel)
  submit.type = 'button'
  submit.dataset.key = 'slot-save'
  submit.addEventListener('click', onSubmit)
  const cancel = el('button', 'ds-button ds-button--ghost', 'Annuler')
  cancel.type = 'button'
  cancel.addEventListener('click', onCancel)
  return {
    root: el('div', 'ds-stack', jour.root, debut.root, fin.root, el('div', 'ds-actions', submit, cancel)),
    setErrors: next => { current = next; setErrors(next) },
    focusError: () => fields[order.find(key => current[key]) ?? 'day'].control.focus(),
  }
}
