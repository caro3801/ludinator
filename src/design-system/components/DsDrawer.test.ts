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
      queueMicrotask(() => this.dispatchEvent(new Event('close')))
    }
  }
})

const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))

type Drawer = HTMLElement & { open(o?: HTMLElement): void; close(): void; readonly body: HTMLElement }

function make(): { drawer: Drawer; dialog: HTMLDialogElement; opener: HTMLButtonElement } {
  const opener = document.createElement('button')
  opener.textContent = 'Ouvrir'
  document.body.append(opener)
  const drawer = document.createElement('ds-drawer') as unknown as Drawer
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

  it('cancel alone does nothing until the native close event', async () => {
    const { drawer, dialog, opener } = make()
    const other = document.createElement('button')
    document.body.append(other)
    const handler = vi.fn()
    drawer.addEventListener('close', handler)
    drawer.open(opener)
    other.focus()
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
    expect(dialog.open).toBe(true)
    expect(handler).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(other)
    dialog.close() // browsers close after an uncancelled cancel
    await flush()
    expect(dialog.open).toBe(false)
    expect(document.activeElement).toBe(opener)
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('close button closes and restores focus', async () => {
    const { drawer, dialog, opener } = make()
    const handler = vi.fn()
    drawer.addEventListener('close', handler)
    drawer.open(opener)
    dialog.querySelector<HTMLButtonElement>('button.ds-button--icon')!.click()
    await flush()
    expect(dialog.open).toBe(false)
    expect(document.activeElement).toBe(opener)
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('close() twice emits a single close event', async () => {
    const { drawer, opener } = make()
    const handler = vi.fn()
    drawer.addEventListener('close', handler)
    drawer.open(opener)
    drawer.close()
    drawer.close()
    await flush()
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('close() when never opened does nothing', () => {
    const { drawer } = make()
    const handler = vi.fn()
    drawer.addEventListener('close', handler)
    drawer.close()
    expect(handler).not.toHaveBeenCalled()
  })

  it('remembers document.activeElement when no opener is given', async () => {
    const { drawer, dialog, opener } = make()
    opener.focus()
    drawer.open()
    dialog.querySelector<HTMLElement>('button')!.focus()
    expect(document.activeElement).not.toBe(opener)
    drawer.close()
    await flush()
    expect(document.activeElement).toBe(opener)
  })

  it('restores focus to an explicit opener that was not the active element', async () => {
    const { drawer, dialog, opener } = make()
    const other = document.createElement('button')
    document.body.append(other)
    other.focus()
    drawer.open(opener)
    drawer.close()
    await flush()
    expect(dialog.open).toBe(false)
    expect(document.activeElement).toBe(opener)
  })

  it('does not restore focus to a disconnected opener', async () => {
    const { drawer, dialog, opener } = make()
    const inside = dialog.querySelector<HTMLElement>('button')!
    drawer.open(opener)
    inside.focus()
    opener.remove()
    drawer.close()
    await flush()
    expect(document.activeElement).toBe(inside)
  })

  it('a close listener that reopens the drawer yields one close event and an open drawer', async () => {
    const { drawer, dialog, opener } = make()
    const handler = vi.fn(() => drawer.open(opener))
    drawer.addEventListener('close', handler, { once: true })
    drawer.open(opener)
    dialog.close()
    await flush()
    expect(handler).toHaveBeenCalledTimes(1)
    expect(dialog.open).toBe(true)
  })

  it('backdrop click closes, inner click does not', () => {
    const { drawer, dialog, opener } = make()
    drawer.open(opener)
    dialog.querySelector<HTMLElement>('#content')!.click()
    expect(dialog.open).toBe(true)
    dialog.click()
    expect(dialog.open).toBe(false)
  })

  it('can reopen and emits one close per opening', async () => {
    const { drawer, opener } = make()
    const handler = vi.fn()
    drawer.addEventListener('close', handler)
    drawer.open(opener); drawer.close(); await flush()
    drawer.open(opener); drawer.close(); await flush()
    expect(handler).toHaveBeenCalledTimes(2)
  })

  describe('content after connect', () => {
    it('exposes the dialog body as the place for content', () => {
      const { drawer, dialog } = make()
      expect(drawer.body).toBe(dialog.querySelector('.ds-drawer__body'))
      expect(drawer.body.querySelector('#content')).not.toBeNull()
    })

    it('body.replaceChildren swaps the content and keeps the drawer working', () => {
      const { drawer, dialog, opener } = make()
      const form = document.createElement('form')
      drawer.body.replaceChildren(form)
      expect(dialog.querySelector('#content')).toBeNull()
      expect(dialog.contains(form)).toBe(true)
      drawer.open(opener)
      expect(dialog.open).toBe(true)
    })

    it('moves children appended to the host after connect into the body', async () => {
      const { drawer, dialog } = make()
      const p = document.createElement('p')
      drawer.append(p, 'texte')
      await flush()
      expect(drawer.body.contains(p)).toBe(true)
      expect(drawer.body.textContent).toContain('texte')
      expect(Array.from(drawer.childNodes)).toEqual([dialog])
    })

    it('host replaceChildren replaces the body content and keeps the dialog', async () => {
      const { drawer, dialog, opener } = make()
      const form = document.createElement('form')
      drawer.replaceChildren(form)
      await flush()
      expect(Array.from(drawer.childNodes)).toEqual([dialog])
      expect(Array.from(drawer.body.childNodes)).toEqual([form])
      drawer.open(opener)
      expect(dialog.open).toBe(true)
    })

    it('open() right after an append (before the observer runs) shows the new content', () => {
      const { drawer, dialog, opener } = make()
      const p = document.createElement('p')
      drawer.replaceChildren(p)
      drawer.open(opener)
      expect(dialog.isConnected).toBe(true)
      expect(dialog.open).toBe(true)
      expect(drawer.body.contains(p)).toBe(true)
    })
  })

  describe('disconnected while open', () => {
    it('closes, restores focus and emits close once', async () => {
      const { drawer, dialog, opener } = make()
      const handler = vi.fn()
      drawer.addEventListener('close', handler)
      drawer.open(opener)
      dialog.querySelector<HTMLElement>('button')!.focus()
      drawer.remove()
      await flush()
      expect(dialog.open).toBe(false)
      expect(document.activeElement).toBe(opener)
      expect(handler).toHaveBeenCalledTimes(1)
    })

    it('can be reinserted and reopened', async () => {
      const { drawer, dialog, opener } = make()
      drawer.open(opener)
      drawer.remove()
      await flush()
      document.body.append(drawer)
      drawer.open(opener)
      expect(dialog.open).toBe(true)
    })

    it('disconnecting a closed drawer emits nothing', () => {
      const { drawer } = make()
      const handler = vi.fn()
      drawer.addEventListener('close', handler)
      drawer.remove()
      expect(handler).not.toHaveBeenCalled()
    })
  })
})
