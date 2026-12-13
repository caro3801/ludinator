import { describe, expect, it, vi } from 'vitest'
import type { ToastOptions } from '../../design-system/components/DsToaster'
import { PendingDeletions } from './pendingDeletions'

type Item = { kind: 'a'; id: string } | { kind: 'b'; id: string; parent: string }

function setup(refusal: (err: unknown) => string | null = () => 'Refusé') {
  const send = vi.fn().mockResolvedValue({})
  const toasts: ToastOptions[] = []
  const changed = vi.fn()
  const command = vi.fn((item: Item) =>
    item.kind === 'a' ? { action: 'DeleteA', payload: { id: item.id } } : { action: 'DeleteB', payload: { parent: item.parent, id: item.id } })
  const deletions = new PendingDeletions<Item>({ send, toast: o => { toasts.push(o) }, changed, command, refusal })
  return { deletions, send, toasts, changed, command }
}

describe('PendingDeletions (generic)', () => {
  it('hides per kind at once and notifies', () => {
    const { deletions, changed } = setup()
    deletions.request({ kind: 'a', id: '1' }, 'm')
    deletions.request({ kind: 'b', id: '2', parent: 'p' }, 'm')
    expect([...deletions.hidden('a')]).toEqual(['1'])
    expect([...deletions.hidden('b')]).toEqual(['2'])
    expect(changed).toHaveBeenCalledTimes(2)
  })

  it('calls command and sends when the toast closes, but not on Annuler', () => {
    const { deletions, send, toasts, command } = setup()
    deletions.request({ kind: 'a', id: '1' }, 'm')
    deletions.request({ kind: 'b', id: '2', parent: 'p' }, 'm')
    expect(command).not.toHaveBeenCalled()
    toasts[0]!.onAction!()
    toasts[0]!.onClose!('action')
    expect(send).not.toHaveBeenCalled()
    expect(deletions.hidden('a').size).toBe(0)
    toasts[1]!.onClose!('timeout')
    expect(send).toHaveBeenCalledWith('DeleteB', { parent: 'p', id: '2' })
  })

  it('restores the item and toasts the refusal message when the server refuses', async () => {
    const { deletions, send, toasts } = setup()
    send.mockRejectedValueOnce(new Error('no'))
    deletions.request({ kind: 'a', id: '1' }, 'm')
    toasts[0]!.onClose!('dismiss')
    await Promise.resolve(); await Promise.resolve()
    expect(deletions.hidden('a').size).toBe(0)
    expect(toasts[1]).toMatchObject({ message: 'Refusé' })
  })

  it('stays silent (but restores) when refusal returns null', async () => {
    const { deletions, send, toasts } = setup(() => null)
    send.mockRejectedValueOnce(new Error('offline'))
    deletions.request({ kind: 'a', id: '1' }, 'm')
    deletions.commitAll()
    await Promise.resolve(); await Promise.resolve()
    expect(deletions.hidden('a').size).toBe(0)
    expect(toasts).toHaveLength(1)
  })
})
