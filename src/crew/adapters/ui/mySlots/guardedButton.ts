import { el } from '../planning/dom'

/**
 * A DS button that stays focusable when unavailable (busy or offline): `aria-disabled="true"` plus a
 * click guard, never the native `disabled`, so keyboard focus is not dropped to <body> while a command
 * is in flight or the connection is lost (WCAG 2.4.3).
 */
export function guardedButton(label: string, variant: string, available: boolean, run: () => void): HTMLButtonElement {
  const button = el('button', `ds-button ds-button--${variant}`, label)
  button.type = 'button'
  if (!available) button.setAttribute('aria-disabled', 'true')
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-disabled') === 'true') return
    run()
  })
  return button
}

/**
 * Replaces `root`'s children and, if focus was inside, puts it back on the new element with the same
 * `data-key`; otherwise on the first button, otherwise on the first child (made focusable with
 * tabindex=-1, e.g. the empty-list message).
 */
export function replaceKeepingFocus(root: HTMLElement, children: Node[]): void {
  const active = document.activeElement
  const hadFocus = active instanceof HTMLElement && root.contains(active)
  const key = hadFocus ? (active as HTMLElement).dataset.key : undefined
  root.replaceChildren(...children)
  if (!hadFocus) return
  const same = key === undefined ? undefined : [...root.querySelectorAll<HTMLElement>('[data-key]')].find(e => e.dataset.key === key)
  const fallback = same ?? root.querySelector<HTMLElement>('button') ?? (root.firstElementChild as HTMLElement | null)
  if (!fallback) return
  if (!fallback.matches('button, [tabindex]')) fallback.tabIndex = -1
  fallback.focus()
}
