// @vitest-environment jsdom
import { it, expect, vi } from 'vitest'
vi.mock('../../client/WsClient', () => ({
  WsClient: vi.fn().mockImplementation(function () {
    return { send: vi.fn().mockResolvedValue({ status: 'ready' }) }
  }),
}))
import './AdminPanel'

it('offers only crew and fest in the reset module select', async () => {
  localStorage.setItem('admin_authenticated', 'true')
  const el = document.createElement('admin-panel')
  document.body.appendChild(el)
  await vi.waitFor(() => expect(el.querySelector('#reset-module')).not.toBeNull())
  const values = [...el.querySelectorAll<HTMLOptionElement>('#reset-module option')].map(o => o.value)
  expect(values).toEqual(['crew', 'fest'])
})
