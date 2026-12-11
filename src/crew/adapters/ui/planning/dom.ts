import type { ToastOptions } from '../../../../design-system/components/DsToaster'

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

/** Default toast: the page's single toaster, held by the shell. */
export function shellToast(options: ToastOptions): void {
  document.querySelector('app-shell')?.toast(options)
}
