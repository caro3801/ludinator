import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import { parseVolunteerList } from '../../../application/planning/bulkAdd'
import { el, field, shellToast, type Field } from '../../../../shared/ui/dom'
import { normalizeName } from '../../../../shared/text/normalizeName'
import { refusalMessage } from './refusals'
import { VOLUNTEER_NAME_TOO_LONG } from '../../../domain/model/VolunteerName'

const addLabel = (n: number): string => `Ajouter ${n} ${n <= 1 ? 'bénévole' : 'bénévoles'}`

/**
 * « Coller une liste »: one name per line, a live preview, then one CreateVolunteer per name, in order.
 * It stops at the first refusal: the failed and unsent names stay in the textarea. Names over 100
 * characters are flagged line by line in the preview, never sent, and stay in the textarea to be shortened.
 * What is typed while the list is being sent stays too.
 */
export class BulkAddVolunteers extends HTMLElement {
  send: (action: string, payload: unknown) => Promise<unknown> = () => Promise.reject(new Error('not connected'))
  /** Injectable for tests; defaults to the shell's toaster. */
  toast: (options: ToastOptions) => void = shellToast

  private names: readonly string[] = []
  private sending = false
  private area?: Field<HTMLTextAreaElement>
  private preview?: HTMLElement
  private submitButton?: HTMLButtonElement

  set existingNames(names: readonly string[]) {
    this.names = names
    this.refresh()
  }

  connectedCallback(): void {
    this.classList.add('ds-stack')
    if (!this.area) this.build()
  }

  private build(): void {
    if (this.area) return
    const textarea = el('textarea')
    textarea.rows = 6
    this.area = field('Un nom par ligne', textarea)
    textarea.addEventListener('input', () => this.refresh())
    this.preview = el('p')
    this.preview.setAttribute('role', 'status')
    this.submitButton = el('button', 'ds-button ds-button--primary')
    this.submitButton.type = 'button'
    this.submitButton.addEventListener('click', () => void this.submit())
    this.replaceChildren(this.area.root, this.preview, this.submitButton)
    this.refresh()
  }

  private refresh(): void {
    if (!this.area) return
    const parsed = parseVolunteerList(this.area.control.value, this.names)
    // Each line ends with a full stop so screen readers pause between them (the <br> alone gives no pause).
    const lines = [parsed.tooLong.length > 0 ? `${parsed.summary}.` : parsed.summary,
      ...parsed.tooLong.map(({ line }) => `Ligne ${line} : ${VOLUNTEER_NAME_TOO_LONG}`)]
    // Every received state comes here: the same text again must not be announced again.
    if (this.preview!.textContent !== lines.join('')) {
      this.preview!.replaceChildren(...lines.flatMap((line, i) => i === 0 ? [line] : [el('br'), line]))
    }
    this.submitButton!.textContent = addLabel(parsed.toCreate.length)
    this.submitButton!.disabled = this.sending || parsed.toCreate.length === 0
  }

  private async submit(): Promise<void> {
    const area = this.area!
    const text = area.control.value
    const { toCreate, tooLong } = parseVolunteerList(text, this.names)
    const kept = tooLong.map(({ name }) => name)
    if (this.sending || toCreate.length === 0) return
    this.sending = true
    this.refresh()
    let added = 0
    let failure: unknown = null
    for (const name of toCreate) {
      try {
        await this.send('CreateVolunteer', { name })
        added++
      } catch (err) {
        failure = err
        break
      }
    }
    this.sending = false
    // Both toasts wait for an open « Annuler »: replacing it would send the deletion it can still cancel.
    if (added === toCreate.length) {
      this.leave(kept, text)
      area.setError(null)
      this.toast({ message: `${added} ${added === 1 ? 'bénévole ajouté·e' : 'bénévoles ajouté·es'}`, waitForAction: true })
    } else {
      this.leave([...toCreate.slice(added), ...kept], text)
      area.setError(refusalMessage(failure))
      this.toast({ message: `${added} sur ${toCreate.length} ajouté·es`, waitForAction: true })
    }
    this.refresh()
    // On the body: the button that had it is disabled while sending. Elsewhere, the person has moved on.
    const active = document.activeElement
    if (active === null || active === document.body || this.contains(active)) area.control.focus()
  }

  /** Leaves these names in the textarea. If `sent` was edited meanwhile, only its other lines go away. */
  private leave(names: readonly string[], sent: string): void {
    const { control } = this.area!
    if (control.value === sent) {
      control.value = names.join('\n')
      return
    }
    const left = new Set(names.map(normalizeName))
    const done = new Set(sent.split('\n').map(normalizeName).filter(name => !left.has(name)))
    // From the last line up, cut out one by one: the caret stays in the line being typed.
    let end = control.value.length
    for (const line of control.value.split('\n').reverse()) {
      const start = end - line.length
      if (done.has(normalizeName(line))) control.setRangeText('', start, Math.min(end + 1, control.value.length), 'preserve')
      end = start - 1
    }
  }
}

if (!customElements.get('bulk-add-volunteers')) customElements.define('bulk-add-volunteers', BulkAddVolunteers)

declare global {
  interface HTMLElementTagNameMap {
    'bulk-add-volunteers': BulkAddVolunteers
  }
}
