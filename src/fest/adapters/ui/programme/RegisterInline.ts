import { el, field, icon } from '../../../../shared/ui/dom'
import { MAX_REGISTRATION_NAME_LENGTH } from '../../../domain/model/Registration'

export interface NameFormOptions {
  submitLabel: 'Valider' | 'Enregistrer'
  closeLabel: 'Fermer' | 'Annuler'
  /** Prefilled name (correction). */
  initial?: string
  /** Register: empty the field and keep the focus after each name (a family is typed name after name). */
  keepOpen: boolean
  /** The name already on the slot that matches `name` (homonym), or null: asks before sending. */
  duplicateOf?: (name: string) => string | null
  /** Returns what to announce politely (e.g. « Léa ajouté·e »), if anything. */
  onSubmit(name: string): string | void
  onClose(): void
}

export interface NameForm {
  root: HTMLFormElement
  input: HTMLInputElement
  focus(): void
}

/**
 * The inline « Nom » field opened under a slot (register) or under a person (correct): validates a
 * non-empty name and, for a homonym, asks inline before sending. The same node is kept across renders,
 * so typing survives a state broadcast.
 */
export function nameForm(options: NameFormOptions): NameForm {
  const input = el('input')
  input.type = 'text'
  input.autocomplete = 'off'
  input.maxLength = MAX_REGISTRATION_NAME_LENGTH
  input.value = options.initial ?? ''
  const name = field('Nom', input)
  const confirmSlot = el('div')
  const submit = el('button', 'ds-button ds-button--primary', options.submitLabel)
  submit.type = 'submit'
  const close = el('button', 'ds-button ds-button--ghost', options.closeLabel)
  close.type = 'button'
  close.addEventListener('click', () => options.onClose())
  // Kept across names: a status region must exist before its text changes to be announced (WCAG 4.1.3).
  const status = el('p', 'ds-visually-hidden')
  status.setAttribute('role', 'status')
  const root = el('form', 'ds-stack', name.root, confirmSlot, el('div', 'ds-actions', submit, close), status)
  root.noValidate = true

  const focus = () => input.focus()
  const send = (value: string) => {
    confirmSlot.replaceChildren()
    const said = options.onSubmit(value)
    if (typeof said === 'string') status.textContent = said
    if (!options.keepOpen) return
    input.value = ''
    focus()
  }

  const ask = (value: string, existing: string) => {
    const question = el('p', 'ds-notice__body', `${existing} est déjà inscrit·e sur ce créneau, l'inscrire quand même ?`)
    question.tabIndex = -1
    const yes = el('button', 'ds-button ds-button--primary', 'Inscrire quand même')
    yes.type = 'button'
    yes.addEventListener('click', () => send(value))
    const no = el('button', 'ds-button ds-button--ghost', 'Annuler')
    no.type = 'button'
    no.addEventListener('click', () => { confirmSlot.replaceChildren(); focus() })
    const notice = el('div', 'ds-notice ds-notice--warning', el('span', 'ds-notice__icon', icon('warning')), question,
      el('div', 'ds-notice__actions', yes, no))
    confirmSlot.replaceChildren(notice)
    question.focus()
    // The focus only brings the text into view: its answers could stay under the bottom bar. (No scrollIntoView in jsdom.)
    notice.scrollIntoView?.({ block: 'nearest' })
  }

  root.addEventListener('submit', e => {
    e.preventDefault()
    const value = input.value.trim()
    if (value === '') {
      name.setError('Indique un nom.')
      focus()
      return
    }
    name.setError(null)
    const existing = options.duplicateOf?.(value) ?? null
    if (existing !== null) ask(value, existing)
    else send(value)
  })
  root.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    options.onClose()
  })
  return { root, input, focus }
}
