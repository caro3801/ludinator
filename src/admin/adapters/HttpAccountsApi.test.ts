import { describe, expect, it, vi } from 'vitest'
import { HttpAccountsApi } from './HttpAccountsApi'
import { AccountsApiError } from '../ports/AccountsApi'

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const api = (fetchFn: typeof fetch) => new HttpAccountsApi(async () => 'tok', fetchFn)

describe('HttpAccountsApi', () => {
  it('list() sends GET /admin/accounts with the Bearer and returns accounts', async () => {
    const accounts = [{ id: 'a', name: 'Ann', username: 'ann', role: 'staff' }]
    const fetchFn = vi.fn(async () => json(200, { accounts }))
    expect(await api(fetchFn as unknown as typeof fetch).list()).toEqual(accounts)
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/admin/accounts')
    expect(init.method ?? 'GET').toBe('GET')
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer tok')
  })

  it('grantStaff() POSTs with the id encoded', async () => {
    const fetchFn = vi.fn(async () => new Response(null, { status: 204 }))
    await api(fetchFn as unknown as typeof fetch).grantStaff('a/b')
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/admin/accounts/a%2Fb/staff')
    expect(init.method).toBe('POST')
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer tok')
  })

  it('turns a non-2xx response into an AccountsApiError with its status', async () => {
    const fetchFn = vi.fn(async () => json(502, { error: 'bad gateway' }))
    const err = await api(fetchFn as unknown as typeof fetch).list().catch(e => e)
    expect(err).toBeInstanceOf(AccountsApiError)
    expect(err.status).toBe(502)
    const err2 = await api(fetchFn as unknown as typeof fetch).grantStaff('x').catch(e => e)
    expect(err2).toBeInstanceOf(AccountsApiError)
    expect(err2.status).toBe(502)
  })

  it('turns a network failure into an AccountsApiError with status 0', async () => {
    const fetchFn = vi.fn(async () => { throw new TypeError('fail') })
    const err = await api(fetchFn as unknown as typeof fetch).list().catch(e => e)
    expect(err).toBeInstanceOf(AccountsApiError)
    expect(err.status).toBe(0)
    const err2 = await api(fetchFn as unknown as typeof fetch).grantStaff('x').catch(e => e)
    expect(err2.status).toBe(0)
  })

  it('refuses a 2xx list body that is not { accounts: [...] }', async () => {
    for (const body of [{}, { accounts: 'no' }, null, [1]]) {
      const fetchFn = vi.fn(async () => json(200, body))
      const err = await api(fetchFn as unknown as typeof fetch).list().catch(e => e)
      expect(err).toBeInstanceOf(AccountsApiError)
      expect(err.status).toBe(200)
    }
    const notJson = vi.fn(async () => new Response('<html>', { status: 200 }))
    const err = await api(notJson as unknown as typeof fetch).list().catch(e => e)
    expect(err).toBeInstanceOf(AccountsApiError)
  })
})
