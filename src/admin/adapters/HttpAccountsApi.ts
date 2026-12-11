import { AccountsApiError, type Account, type AccountsApi } from '../ports/AccountsApi'

export class HttpAccountsApi implements AccountsApi {
  constructor(
    private readonly getToken: () => Promise<string>,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async list(): Promise<Account[]> {
    const response = await this.request('/admin/accounts', 'GET')
    let body: unknown
    try {
      body = await response.json()
    } catch {
      throw new AccountsApiError(response.status, 'invalid accounts response')
    }
    const accounts = (body as { accounts?: unknown } | null)?.accounts
    if (!Array.isArray(accounts)) throw new AccountsApiError(response.status, 'invalid accounts response')
    return accounts as Account[]
  }

  async grantStaff(accountId: string): Promise<void> {
    await this.request(`/admin/accounts/${encodeURIComponent(accountId)}/staff`, 'POST')
  }

  private async request(url: string, method: 'GET' | 'POST'): Promise<Response> {
    let response: Response
    try {
      const token = await this.getToken()
      const send = this.fetchFn // detached call: a bare `fetch` must not run with `this` set to the adapter
      response = await send(url, { method, headers: { Authorization: `Bearer ${token}` } })
    } catch {
      throw new AccountsApiError(0, 'network failure')
    }
    if (!response.ok) throw new AccountsApiError(response.status)
    return response
  }
}
