import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import './DsDrawer'

beforeAll(() => {
  const proto = HTMLDialogElement.prototype
  if (!proto.showModal) {
    proto.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  }
  if (!proto.close) {
    proto.close = function (this: HTMLDialogElement) {
      if (!this.hasAttribute('open')) return
      this.removeAttribute('open')
      this.dispatchEvent(new Event('close'))
    }
  }
})

function make(): { drawer: HTMLElement & { open(o?: HTMLElement): void; close(): void }; dialog: HTMLDialogElement; opener: HTMLButtonElement } {
  const opener = document.createElement('button')
  opener.textContent = 'Ouvrir'
  document.body.append(opener)
  const drawer = document.createElement('ds-drawer')
  drawer.setAttribute('heading', 'Bar')
  drawer.innerHTML = '<p id="content">Contenu</p>'
  document.body.append(drawer)
  return { drawer, dialog: drawer.querySelector('dialog')!, opener }
}

describe('ds-drawer', () => {
  beforeEach(() => { document.body.innerHTML = '' })

  it('wraps a dialog labelled by its heading and moves author content in', () => {
    const { dialog } = make()
    const h2 = dialog.querySelector('h2')!
    expect(h2.textContent).toBe('Bar')
    expect(dialog.getAttribute('aria-labelledby')).toBe(h2.id)
    expect(dialog.querySelector('#content')).not.toBeNull()
    const close = dialog.querySelector('button.ds-button--ghost.ds-button--icon')!
    expect(close.getAttribute('type')).toBe('button')
    const icon = close.querySelector('ds-icon')!
    expect(icon.getAttribute('name')).toBe('close')
    expect(icon.getAttribute('label')).toBe('Fermer')
  })

  it('updates the heading when the attribute changes', () => {
    const { drawer, dialog } = make()
    drawer.setAttribute('heading', 'Accueil')
    expect(dialog.querySelector('h2')!.textContent).toBe('Accueil')
  })

  it('does not rebuild on reconnect', () => {
    const { drawer, dialog } = make()
    document.body.append(drawer)
    expect(drawer.querySelectorAll('dialog')).toHaveLength(1)
    expect(drawer.querySelector('dialog')).toBe(dialog)
    expect(dialog.querySelectorAll('#content')).toHaveLength(1)
  })

  it('opens modally', () => {
    const { drawer, dialog, opener } = make()
    drawer.open(opener)
    expect(dialog.open).toBe(true)
  })

  it('open() while open does nothing', () => {
    const { drawer, dialog, opener } = make()
    const spy = vi.spyOn(dialog, 'showModal')
    drawer.open(opener)
    drawer.open(opener)
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('cancel closes and restores focus to opener, one close event', () => {
    const { drawer, dialog, opener } = make()
    const handler = vi.fn()
    drawer.addEventListener('close', handler)
    drawer.open(opener)
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
    dialog.close() // browsers close after an uncancelled cancel
    expect(dialog.open).toBe(false)
    expect(document.activeElement).toBe(opener)
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('close button closes and restores focus', () => {
    const { drawer, dialog, opener } = make()
    const handler = vi.fn()
    drawer.addEventListener('close', handler)
    drawer.open(opener)
    dialog.querySelector<HTMLButtonElement>('button.ds-button--icon')!.click()
    expect(dialog.open).toBe(false)
    expect(document.activeElement).toBe(opener)
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('close() twice emits a single close event', () => {
    const { drawer, opener } = make()
    const handler = vi.fn()
    drawer.addEventListener('close', handler)
    drawer.open(opener)
    drawer.close()
    drawer.close()
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('close() when never opened does nothing', () => {
    const { drawer } = make()
    const handler = vi.fn()
    drawer.addEventListener('close', handler)
    drawer.close()
    expect(handler).not.toHaveBeenCalled()
  })

  it('remembers document.activeElement when no opener is given', () => {
    const { drawer, opener } = make()
    opener.focus()
    drawer.open()
    drawer.close()
    expect(document.activeElement).toBe(opener)
  })

  it('does not restore focus to a disconnected opener', () => {
    const { drawer, opener } = make()
    drawer.open(opener)
    opener.remove()
    expect(() => drawer.close()).not.toThrow()
  })

  it('backdrop click closes, inner click does not', () => {
    const { drawer, dialog, opener } = make()
    drawer.open(opener)
    dialog.querySelector<HTMLElement>('#content')!.click()
    expect(dialog.open).toBe(true)
    dialog.click()
    expect(dialog.open).toBe(false)
  })

  it('can reopen and emits one close per opening', () => {
    const { drawer, opener } = make()
    const handler = vi.fn()
    drawer.addEventListener('close', handler)
    drawer.open(opener); drawer.close()
    drawer.open(opener); drawer.close()
    expect(handler).toHaveBeenCalledTimes(2)
  })
})
