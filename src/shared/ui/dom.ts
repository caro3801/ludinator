import type { ToastOptions } from '../../design-system/components/DsToaster'

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  node.append(...children)
  return node
}

export function icon(name: string): HTMLElement {
  const i = document.createElement('ds-icon')
  i.setAttribute('name', name)
  return i
}

/** Short facts side by side (hours, place, names): the design-system gap tells them apart, no sign between them. */
export function parts(className: string, ...texts: ReadonlyArray<string | null | undefined>): HTMLSpanElement {
  const spans = texts.filter((t): t is string => Boolean(t)).map(t => el('span', undefined, t))
  // The space is for the accessible name; a flex container does not show it.
  return el('span', `${className} ds-parts`.trim(), ...spans.flatMap((s, i) => (i === 0 ? [s] : [' ', s])))
}

/** Default toast: the page's single toaster, held by the shell. */
export function shellToast(options: ToastOptions): void {
  document.querySelector('app-shell')?.toast(options)
}

/** A design-system section named by its heading. `id` is given to the heading: unique in the page. */
export function section(id: string, heading: HTMLElement, ...content: HTMLElement[]): HTMLElement {
  heading.id = id
  const node = el('section', 'ds-section', heading, ...content)
  node.setAttribute('aria-labelledby', id)
  return node
}

let nextFieldId = 0

export type FieldControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

export interface Field<C extends FieldControl = FieldControl> {
  root: HTMLElement
  control: C
  /** Fills (or, with null, empties) the permanent live region and flags the control. */
  setError(message: string | null): void
  /** Takes the hint away, once it has nothing more to say. */
  removeHint(): void
}

/** A control and its button on one row, inside a field, between the label and the error. */
export function fieldRow(control: FieldControl, button: HTMLButtonElement): HTMLElement {
  return el('div', 'ds-field__row', control, button)
}

/** A design-system field: label, control (with its button, if any), optional hint, and its single permanent error region. */
export function field<C extends FieldControl>(label: string, control: C, hint?: string, button?: HTMLButtonElement): Field<C> {
  const id = `ds-f-${nextFieldId++}`
  control.id = id
  control.classList.add('ds-field__input')
  const describedBy: string[] = []
  const children: HTMLElement[] = [el('label', 'ds-field__label', label), button ? fieldRow(control, button) : control]
  ;(children[0] as HTMLLabelElement).htmlFor = id
  if (hint) {
    const p = el('p', 'ds-field__hint', hint)
    p.id = `${id}-hint`
    describedBy.push(p.id)
    children.push(p)
  }
  const error = el('p', 'ds-field__error')
  error.id = `${id}-err`
  error.setAttribute('aria-live', 'polite')
  describedBy.push(error.id)
  children.push(error)
  control.setAttribute('aria-describedby', describedBy.join(' '))
  return {
    root: el('div', 'ds-field', ...children),
    control,
    setError(message) {
      if (message === null) {
        error.replaceChildren()
        control.removeAttribute('aria-invalid')
        return
      }
      error.replaceChildren(icon('warning'), el('span', undefined, message))
      control.setAttribute('aria-invalid', 'true')
    },
    removeHint() {
      children.find(c => c.id === `${id}-hint`)?.remove()
      control.setAttribute('aria-describedby', error.id)
    },
  }
}

/**
 * The row to focus after row `lost` disappeared from `before` (the previous order of row ids):
 * the next row still present, else the previous one, else null.
 */
export function neighbourRow(before: readonly string[], lost: string, present: (id: string) => boolean): string | null {
  const index = before.indexOf(lost)
  if (index < 0) return null
  return [...before.slice(index + 1), ...before.slice(0, index).reverse()].find(present) ?? null
}
