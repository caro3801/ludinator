import { describe, it, expect } from 'vitest'
import { FakeUserDirectory } from './FakeUserDirectory'
import { UnknownAccountError } from '../ports/UserDirectory'

describe('FakeUserDirectory', () => {
  it('lists the accounts it was given', async () => {
    const dir = new FakeUserDirectory([{ id: 'u1', name: 'Léa Martin', username: 'lea', role: null }])
    expect(await dir.listAccounts()).toEqual([{ id: 'u1', name: 'Léa Martin', username: 'lea', role: null }])
  })

  it('grantStaff gives the staff role, then listAccounts reflects it', async () => {
    const dir = new FakeUserDirectory([{ id: 'u1', name: 'Léa Martin', username: 'lea', role: null }])
    await dir.grantStaff('u1')
    expect((await dir.listAccounts())[0].role).toBe('staff')
  })

  it('grantStaff keeps an admin admin', async () => {
    const dir = new FakeUserDirectory([{ id: 'a', name: 'Boss', username: 'boss', role: 'admin' }])
    await dir.grantStaff('a')
    expect((await dir.listAccounts())[0].role).toBe('admin')
  })

  it('grantStaff on an unknown account raises UnknownAccountError', async () => {
    await expect(new FakeUserDirectory([]).grantStaff('ghost')).rejects.toBeInstanceOf(UnknownAccountError)
  })

  it('does not let callers mutate its state through returned accounts', async () => {
    const dir = new FakeUserDirectory([{ id: 'u1', name: 'L', username: 'l', role: null }])
    ;(await dir.listAccounts())[0].role = 'admin'
    expect((await dir.listAccounts())[0].role).toBeNull()
  })
})
