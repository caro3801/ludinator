import { describe, expect, it, vi } from 'vitest'
import type { ToastOptions } from '../../../../design-system/components/DsToaster'
import { PendingDeletions } from './pendingDeletions'

function setup() {
  const send = vi.fn().mockResolvedValue({})
  const toasts: ToastOptions[] = []
  const changed = vi.fn()
  const deletions = new PendingDeletions({ send, toast: o => { toasts.push(o) }, changed })
  return { deletions, send, toasts, changed }
}

describe('PendingDeletions.commitAll (page left before the toast closed)', () => {
  it('sends every pending deletion at once', () => {
    const { deletions, send } = setup()
    deletions.request({ kind: 'post', id: 'bar' }, 'Poste supprimé', 'Poste non supprimé')
    deletions.request({ kind: 'slot', id: 's1', postId: 'cuisine' }, 'Créneau supprimé', 'Créneau non supprimé')
    deletions.request({ kind: 'volunteer', id: 'tom' }, 'Bénévole supprimé', 'Bénévole non supprimé')
    deletions.commitAll()
    expect(send.mock.calls).toEqual([
      ['DeletePost', { postId: 'bar' }],
      ['RemoveSlotFromPost', { postId: 'cuisine', slotId: 's1' }],
      ['DeleteVolunteer', { volunteerId: 'tom' }],
    ])
  })

  it('never sends twice: a toast closing later does nothing, and neither does Annuler', () => {
    const { deletions, send, toasts } = setup()
    deletions.request({ kind: 'post', id: 'bar' }, 'Poste supprimé', 'Poste non supprimé')
    deletions.commitAll()
    toasts[0]!.onClose!('dismiss')
    toasts[0]!.onAction!()
    expect(send).toHaveBeenCalledTimes(1)
    expect(deletions.posts.has('bar')).toBe(true)
    deletions.commitAll()
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('does not send an item already restored by Annuler', () => {
    const { deletions, send, toasts } = setup()
    deletions.request({ kind: 'post', id: 'bar' }, 'Poste supprimé', 'Poste non supprimé')
    toasts[0]!.onAction!()
    toasts[0]!.onClose!('action')
    deletions.commitAll()
    expect(send).not.toHaveBeenCalled()
  })
})
