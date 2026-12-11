import type { FestivalDay } from '../../../domain/edition/editionDays'
import { el, field } from './dom'

export interface SlotDraft { day: string; startTime: string; endTime: string }

interface Options {
  days: readonly FestivalDay[]
  draft: SlotDraft
  /** Refusal shown in the first field's error region (the slot's, whatever the field at fault). */
  error: string | null
  submitLabel: 'Ajouter' | 'Enregistrer'
  onSubmit(): void
  onCancel(): void
}

function dayControl(days: readonly FestivalDay[], draft: SlotDraft): HTMLInputElement | HTMLSelectElement {
  if (days.length === 0) {
    const input = el('input')
    input.type = 'text'
    input.value = draft.day
    return input
  }
  const select = el('select')
  const names = days.map(d => d.name)
  if (draft.day && !names.includes(draft.day)) names.push(draft.day)
  for (const name of names) {
    const option = el('option', undefined, name)
    option.value = name
    select.append(option)
  }
  if (draft.day) select.value = draft.day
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
  /** Changes the text of the existing live region (announced), and flags the Jour field. */
  setError(message: string | null): void
  focusError(): void
}

export function slotForm({ days, draft, error, submitLabel, onSubmit, onCancel }: Options): SlotForm {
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
  if (error) jour.setError(error)

  const submit = el('button', 'ds-button ds-button--primary', submitLabel)
  submit.type = 'button'
  submit.dataset.key = 'slot-save'
  submit.addEventListener('click', onSubmit)
  const cancel = el('button', 'ds-button ds-button--ghost', 'Annuler')
  cancel.type = 'button'
  cancel.addEventListener('click', onCancel)
  return {
    root: el('div', undefined, jour.root, debut.root, fin.root, el('div', undefined, submit, cancel)),
    setError: message => jour.setError(message),
    focusError: () => jour.control.focus(),
  }
}
