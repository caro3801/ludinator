import { describe, it, expect, beforeEach, vi } from 'vitest'
import { ConnectionGateway, AUTH_DEADLINE_MS, MAX_FAILED_AUTH_ATTEMPTS, WEBSOCKET_LIMITS, type ConnectionData, type GatewaySocket, type GatewayTimers } from './ConnectionGateway'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CommandDispatcher } from './CommandDispatcher'
import { EventStore } from './EventStore'
import { ResetModule } from './application/usecases/ResetModule'
import type { TokenVerifier } from './auth/ports/TokenVerifier'
import type { ModuleName } from '../shared/types'

const EXP = 2_000_000_000 // seconds
const LATER_EXP = 2_100_000_000

function claims(roles: string[], extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { sub: `user-${roles.join('-') || 'none'}`, name: `Name ${roles.join(' ')}`, exp: EXP, realm_access: { roles }, ...extra }
}

const TOKENS: Record<string, Record<string, unknown>> = {
  'admin-token': claims(['admin']),
  'staff-token': claims(['staff']),
  'u1-staff-token': claims(['staff'], { sub: 'u-1' }),
  'staff-later': claims(['staff'], { exp: LATER_EXP }),
  'admin-later': claims(['admin'], { exp: LATER_EXP }),
  /** The staff account, promoted admin in Keycloak. */
  'staff-promoted': claims(['admin'], { sub: 'user-staff' }),
  'norole-token': claims([]),
  'nosub-token': claims(['staff'], { sub: undefined }),
}

class FakeVerifier implements TokenVerifier {
  pending: ((v: unknown) => void) | null = null
  /** Deferred verifications by token (`deferred-*`), settled by the test. */
  deferred = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void }>()
  async verify(token: string): Promise<unknown> {
    if (token === 'deferred') return new Promise(resolve => { this.pending = resolve })
    if (token.startsWith('deferred-')) return new Promise((resolve, reject) => { this.deferred.set(token, { resolve, reject }) })
    const c = TOKENS[token]
    if (!c) throw new Error('bad signature')
    return c
  }
}

interface FakeWs extends GatewaySocket {
  sent: Record<string, unknown>[]
  closed: { code?: number; reason?: string } | null
}

function fakeWs(): FakeWs {
  const sent: Record<string, unknown>[] = []
  const ws: FakeWs = {
    data: { identity: null } as ConnectionData,
    send: (m: string) => { sent.push(JSON.parse(m)) },
    close: (code?: number, reason?: string) => { ws.closed = { code, reason } },
    sent,
    closed: null,
  }
  return ws
}

class FakeTimers implements GatewayTimers {
  timers: { fn: () => void; ms: number; cleared: boolean }[] = []
  set(fn: () => void, ms: number): unknown {
    const timer = { fn, ms, cleared: false }
    this.timers.push(timer)
    return timer
  }
  clear(handle: unknown): void {
    (handle as { cleared: boolean }).cleared = true
  }
  /** Fires every timer that has not been cleared. */
  fire(): void {
    for (const t of this.timers) if (!t.cleared) t.fn()
  }
}

function cmd(id: string, module: string, action: string, payload: unknown = {}): string {
  return JSON.stringify({ id, module, action, payload })
}

describe('ConnectionGateway', () => {
  let store: EventStore
  let dispatcher: CommandDispatcher
  let verifier: FakeVerifier
  let resetModule: (m: ModuleName) => Promise<void>
  let clock: number
  let timers: FakeTimers
  let gateway: ConnectionGateway

  beforeEach(() => {
    store = new EventStore(':memory:')
    dispatcher = new CommandDispatcher(store)
    verifier = new FakeVerifier()
    const reset = new ResetModule(store)
    resetModule = vi.fn((m: ModuleName) => reset.execute(m))
    clock = EXP * 1000 - 60_000
    timers = new FakeTimers()
    gateway = new ConnectionGateway({ verifier, dispatcher, resetModule, now: () => clock, timers })
  })

  function eventCount(): number {
    return ['crew', 'fest', 'admin'].reduce((n, m) => n + store.replayModule(m).length, 0)
  }

  async function connect(token?: string): Promise<FakeWs> {
    const ws = fakeWs()
    gateway.open(ws)
    if (token) {
      await gateway.message(ws, JSON.stringify({ type: 'auth', token }))
      ws.sent.length = 0
    }
    return ws
  }

  async function createActivityWithSlot(admin: FakeWs): Promise<{ activityId: string; slotId: string }> {
    // Slots only sit on festival days: 2026-07-04 is a samedi.
    store.append({ id: 'days', module: 'crew', type: 'EditionDaysSet', aggregateId: null, payload: { dates: ['2026-07-04'] }, occurredAt: '2024-01-01T00:00:00.000Z' })
    await gateway.message(admin, cmd('a1', 'fest', 'CreateActivity', { name: 'Quiz', location: null }))
    const fest1 = dispatcher.snapshots().find(s => s.module === 'fest')!.data as { activities: { id: string }[] }
    const activityId = fest1.activities[0].id
    await gateway.message(admin, cmd('a2', 'fest', 'AddSlotToActivity', { activityId, day: 'samedi', startTime: '10:00', endTime: '12:00' }))
    const fest2 = dispatcher.snapshots().find(s => s.module === 'fest')!.data as { activities: { slots: { id: string }[] }[] }
    admin.sent.length = 0
    return { activityId, slotId: fest2.activities[0].slots[0].id }
  }

  it('sends nothing on open', () => {
    const ws = fakeWs()
    gateway.open(ws)
    expect(ws.sent).toEqual([])
  })

  it('refuses a command before auth', async () => {
    const ws = await connect()
    await gateway.message(ws, cmd('c1', 'fest', 'CreateActivity', { name: 'Quiz', location: null }))
    expect(ws.sent).toEqual([{ id: 'c1', ok: false, error: 'unauthenticated' }])
    expect(eventCount()).toBe(0)
  })

  it('valid staff auth answers auth ok then crew and fest state', async () => {
    const ws = await connect()
    await gateway.message(ws, JSON.stringify({ type: 'auth', token: 'staff-token' }))
    // expiresIn: ms left before the token's exp, on the server clock (the client renews ahead of it).
    expect(ws.sent[0]).toEqual({ type: 'auth', ok: true, user: { id: 'user-staff', name: 'Name staff', role: 'staff' }, expiresIn: 60_000 })
    expect(ws.sent.slice(1).map(m => [m.type, m.module])).toEqual([['state', 'crew'], ['state', 'fest']])
    expect(ws.data.identity?.role).toBe('staff')
  })

  describe('renewal: a new token on an identified socket, before exp', () => {
    it('keeps the identity while the token is verified: commands pass and broadcasts arrive meanwhile', async () => {
      const admin = await connect('admin-token')
      const { activityId, slotId } = await createActivityWithSlot(admin)
      const staff = await connect('staff-token')
      const renewal = gateway.message(staff, JSON.stringify({ type: 'auth', token: 'deferred-renew' }))

      await gateway.message(staff, cmd('r1', 'fest', 'RegisterToActivity', { activityId, slotId, registrationId: 'reg-1', personName: 'Alice' }))
      await gateway.message(admin, cmd('c2', 'fest', 'CreateActivity', { name: 'Tournoi', location: null }))
      expect(staff.sent[0]).toEqual({ id: 'r1', ok: true })
      expect(staff.sent.slice(1).map(m => [m.type, m.module])).toEqual([['state', 'fest'], ['state', 'fest']])
      expect(staff.sent.some(m => m.type === 'auth')).toBe(false)

      verifier.deferred.get('deferred-renew')!.resolve(claims(['staff'], { exp: LATER_EXP }))
      await renewal
    })

    it('answers auth ok with the new expiresIn and sends the states only once (no snapshot again, no expired notice)', async () => {
      const staff = await connect('staff-token')
      await gateway.message(staff, JSON.stringify({ type: 'auth', token: 'staff-later' }))
      expect(staff.sent).toEqual([
        { type: 'auth', ok: true, user: { id: 'user-staff', name: 'Name staff', role: 'staff' }, expiresIn: LATER_EXP * 1000 - clock },
      ])
    })

    it('extends the identity: past the old exp, commands pass and broadcasts still arrive, never « expired »', async () => {
      const admin = await connect('admin-later')
      const staff = await connect('staff-token')
      await gateway.message(staff, JSON.stringify({ type: 'auth', token: 'staff-later' }))
      staff.sent.length = 0
      clock = EXP * 1000 + 1

      await gateway.message(admin, cmd('c1', 'fest', 'CreateActivity', { name: 'Quiz', location: null }))
      expect(staff.sent).toEqual([expect.objectContaining({ type: 'state', module: 'fest' })])
      await gateway.message(staff, cmd('c2', 'crew', 'SetVolunteerPresence', { presences: [] }))
      expect(staff.sent.some(m => m.type === 'auth')).toBe(false)
      expect(staff.sent.some(m => m.error === 'unauthenticated')).toBe(false)
    })
  })

  it('a renewal with the token of another account is refused: the socket loses its identity', async () => {
    const staff = await connect('staff-token')
    await gateway.message(staff, JSON.stringify({ type: 'auth', token: 'admin-token' }))
    expect(staff.sent).toEqual([{ type: 'auth', ok: false, error: 'invalid-token' }])
    expect(staff.data.identity).toBeNull()
    staff.sent.length = 0
    await gateway.message(staff, cmd('c1', 'fest', 'CreateActivity', { name: 'Quiz', location: null }))
    expect(staff.sent).toEqual([{ id: 'c1', ok: false, error: 'unauthenticated' }])
  })

  it('invalid token answers invalid-token and sends no state', async () => {
    const ws = await connect()
    await gateway.message(ws, JSON.stringify({ type: 'auth', token: 'forged' }))
    expect(ws.sent).toEqual([{ type: 'auth', ok: false, error: 'invalid-token' }])
    expect(ws.data.identity).toBeNull()
  })

  it('a token the verifier tolerates but already past exp answers invalid-token, no state', async () => {
    clock = EXP * 1000 + 10_000 // within the verifier's 30 s clock tolerance
    const ws = await connect()
    await gateway.message(ws, JSON.stringify({ type: 'auth', token: 'staff-token' }))
    expect(ws.sent).toEqual([{ type: 'auth', ok: false, error: 'invalid-token' }])
    expect(ws.data.identity).toBeNull()
  })

  it('token without role answers no-role, no identity, no state', async () => {
    const ws = await connect()
    await gateway.message(ws, JSON.stringify({ type: 'auth', token: 'norole-token' }))
    expect(ws.sent).toEqual([{ type: 'auth', ok: false, error: 'no-role' }])
    expect(ws.data.identity).toBeNull()
  })

  it('token with a role but no sub answers invalid-token', async () => {
    const ws = await connect()
    await gateway.message(ws, JSON.stringify({ type: 'auth', token: 'nosub-token' }))
    expect(ws.sent).toEqual([{ type: 'auth', ok: false, error: 'invalid-token' }])
  })

  it('non-string or huge token answers invalid-token without calling the verifier', async () => {
    const spy = vi.spyOn(verifier, 'verify')
    const ws = await connect()
    await gateway.message(ws, JSON.stringify({ type: 'auth', token: 42 }))
    await gateway.message(ws, JSON.stringify({ type: 'auth', token: 'x'.repeat(16 * 1024 + 1) }))
    expect(ws.sent).toEqual([
      { type: 'auth', ok: false, error: 'invalid-token' },
      { type: 'auth', ok: false, error: 'invalid-token' },
    ])
    expect(spy).not.toHaveBeenCalled()
  })

  it('staff crew/CreateVolunteer is forbidden: store unchanged, no broadcast', async () => {
    const staff = await connect('staff-token')
    const other = await connect('admin-token')
    await gateway.message(staff, cmd('c1', 'crew', 'CreateVolunteer', { name: 'Alice' }))
    expect(staff.sent).toEqual([{ id: 'c1', ok: false, error: 'forbidden' }])
    expect(other.sent).toEqual([])
    expect(eventCount()).toBe(0)
  })

  it('staff fest/RegisterToActivity passes and broadcasts only to authenticated connections', async () => {
    const admin = await connect('admin-token')
    const staff = await connect('staff-token')
    const anonymous = await connect()
    const { activityId, slotId } = await createActivityWithSlot(admin)
    staff.sent.length = 0

    await gateway.message(staff, cmd('r1', 'fest', 'RegisterToActivity', { activityId, slotId, registrationId: 'reg-1', personName: 'Alice' }))

    expect(staff.sent[0]).toEqual({ id: 'r1', ok: true })
    expect(staff.sent[1]).toMatchObject({ type: 'state', module: 'fest' })
    expect(admin.sent).toEqual([expect.objectContaining({ type: 'state', module: 'fest' })])
    expect(anonymous.sent).toEqual([])
  })

  it('a command replayed on a new connection after a lost ack is an idempotent success: no new event, no broadcast', async () => {
    const admin = await connect('admin-token')
    const { activityId, slotId } = await createActivityWithSlot(admin)
    const register = cmd('r1', 'fest', 'RegisterToActivity', { activityId, slotId, registrationId: 'reg-1', personName: 'Alice' })
    const lost = await connect('staff-token')
    await gateway.message(lost, register)
    gateway.close(lost)
    admin.sent.length = 0
    const before = eventCount()

    const staff = await connect('staff-token')
    await gateway.message(staff, register)

    expect(staff.sent).toEqual([{ id: 'r1', ok: true, duplicate: true }])
    expect(admin.sent).toEqual([])
    expect(eventCount()).toBe(before)
  })

  it('a malformed staff payload answers bad-request: no event, no broadcast', async () => {
    const admin = await connect('admin-token')
    const { activityId, slotId } = await createActivityWithSlot(admin)
    const staff = await connect('staff-token')
    const before = eventCount()

    await gateway.message(staff, cmd('r1', 'fest', 'RegisterToActivity', { activityId, slotId, registrationId: 'reg-1', personName: 'x'.repeat(101) }))
    await gateway.message(staff, cmd('r2', 'fest', 'RegisterToActivity', { activityId, slotId, registrationId: 'reg-1', personName: 42 }))

    expect(staff.sent).toEqual([
      { id: 'r1', ok: false, error: 'bad-request' },
      { id: 'r2', ok: false, error: 'bad-request' },
    ])
    expect(admin.sent).toEqual([])
    expect(eventCount()).toBe(before)
  })

  it('expired identity is refused, then a new auth lets the same command pass', async () => {
    const admin = await connect('admin-token')
    const { activityId, slotId } = await createActivityWithSlot(admin)
    const staff = await connect('staff-token')
    clock = EXP * 1000
    const register = cmd('r1', 'fest', 'RegisterToActivity', { activityId, slotId, registrationId: 'reg-1', personName: 'Alice' })

    await gateway.message(staff, register)
    expect(staff.sent).toEqual([
      { type: 'auth', ok: false, error: 'expired' },
      { id: 'r1', ok: false, error: 'unauthenticated' },
    ])

    await gateway.message(staff, JSON.stringify({ type: 'auth', token: 'staff-later' }))
    staff.sent.length = 0
    await gateway.message(staff, register)
    expect(staff.sent[0]).toEqual({ id: 'r1', ok: true })
  })

  it('a failed auth clears the previous identity and stops broadcasts', async () => {
    const admin = await connect('admin-token')
    const staff = await connect('staff-token')
    await gateway.message(staff, JSON.stringify({ type: 'auth', token: 'forged' }))
    expect(staff.data.identity).toBeNull()
    staff.sent.length = 0

    await gateway.message(staff, cmd('c1', 'fest', 'CreateActivity', { name: 'Quiz', location: null }))
    expect(staff.sent).toEqual([{ id: 'c1', ok: false, error: 'unauthenticated' }])
    await gateway.message(admin, cmd('c2', 'fest', 'CreateActivity', { name: 'Quiz', location: null }))
    expect(staff.sent).toHaveLength(1)
  })

  it('a successful re-auth of the same account replaces the identity (new role)', async () => {
    const ws = await connect('staff-token')
    await gateway.message(ws, JSON.stringify({ type: 'auth', token: 'staff-promoted' }))
    expect(ws.data.identity?.role).toBe('admin')
  })

  it('a connection closed during verification is not authenticated afterwards', async () => {
    const admin = await connect('admin-token')
    const ws = await connect()
    const pending = gateway.message(ws, JSON.stringify({ type: 'auth', token: 'deferred' }))
    gateway.close(ws)
    verifier.pending!(TOKENS['staff-token'])
    await pending
    expect(ws.sent).toEqual([])
    await gateway.message(admin, cmd('c1', 'fest', 'CreateActivity', { name: 'Quiz', location: null }))
    expect(ws.sent).toEqual([])
  })

  it('admin admin/ResetModule resets and broadcasts snapshots to authenticated connections', async () => {
    const admin = await connect('admin-token')
    const staff = await connect('staff-token')
    const anonymous = await connect()
    await gateway.message(admin, cmd('x1', 'admin', 'ResetModule', { module: 'fest' }))
    expect(resetModule).toHaveBeenCalledWith('fest')
    expect(admin.sent[0]).toEqual({ id: 'x1', ok: true })
    expect(admin.sent.slice(1).map(m => m.module)).toEqual(['crew', 'fest'])
    expect(staff.sent.map(m => m.module)).toEqual(['crew', 'fest'])
    expect(anonymous.sent).toEqual([])
  })

  it('admin/ResetModule keeps the journal: the broadcast Fest state is empty, the events stay', async () => {
    const admin = await connect('admin-token')
    await gateway.message(admin, cmd('c1', 'fest', 'CreateActivity', { name: 'Quiz', location: null }))
    admin.sent.length = 0
    await gateway.message(admin, cmd('x1', 'admin', 'ResetModule', { module: 'fest' }))
    expect(admin.sent.find(m => m.module === 'fest')).toMatchObject({ data: { activities: [] } })
    expect(store.replayModule('fest')).toHaveLength(1)
  })

  it('admin/ResetModule with an unknown module is a bad-request', async () => {
    const admin = await connect('admin-token')
    await gateway.message(admin, cmd('x1', 'admin', 'ResetModule', { module: 'admin' }))
    await gateway.message(admin, cmd('x2', 'admin', 'ResetModule', null))
    expect(admin.sent).toEqual([
      { id: 'x1', ok: false, error: 'bad-request' },
      { id: 'x2', ok: false, error: 'bad-request' },
    ])
    expect(resetModule).not.toHaveBeenCalled()
  })

  it('staff admin/ResetModule is forbidden', async () => {
    const staff = await connect('staff-token')
    await gateway.message(staff, cmd('x1', 'admin', 'ResetModule', { module: 'fest' }))
    expect(staff.sent).toEqual([{ id: 'x1', ok: false, error: 'forbidden' }])
    expect(resetModule).not.toHaveBeenCalled()
  })

  it('removed admin password actions are forbidden', async () => {
    const admin = await connect('admin-token')
    for (const action of ['CheckAdminSetup', 'Setup' + 'Admin', 'Admin' + 'Login']) {
      await gateway.message(admin, cmd(action, 'admin', action))
    }
    expect(admin.sent.map(m => m.error)).toEqual(['forbidden', 'forbidden', 'forbidden'])
  })

  it('never throws on malformed input; answers bad-request when an id is readable', async () => {
    const ws = await connect('admin-token')
    await gateway.message(ws, 'pas du json')
    await gateway.message(ws, 'null')
    await gateway.message(ws, '42')
    await gateway.message(ws, JSON.stringify({ type: 'other' }))
    await gateway.message(ws, JSON.stringify({ id: 'b1', module: 'fest' }))
    await gateway.message(ws, Buffer.from(JSON.stringify({ id: 'b2', action: 'X' })))
    expect(ws.sent).toEqual([
      { id: 'b1', ok: false, error: 'bad-request' },
      { id: 'b2', ok: false, error: 'bad-request' },
    ])
  })

  describe('expired identities', () => {
    const create = (id: string) => cmd(id, 'fest', 'CreateActivity', { name: `Quiz ${id}`, location: null })
    const states = (ws: FakeWs) => ws.sent.filter(m => m.type === 'state')
    const EXPIRED = { type: 'auth', ok: false, error: 'expired' }

    it('an expired socket gets no state after an admin command, only the expired notice once', async () => {
      const admin = await connect('admin-later')
      const staff = await connect('staff-token')
      clock = EXP * 1000

      await gateway.message(admin, create('c1'))
      await gateway.message(admin, create('c2'))

      expect(states(staff)).toEqual([])
      expect(staff.sent).toEqual([EXPIRED])
      expect(staff.data.identity).toBeNull()
    })

    it('after a fresh auth the expired socket receives state again', async () => {
      const admin = await connect('admin-later')
      const staff = await connect('staff-token')
      clock = EXP * 1000
      await gateway.message(admin, create('c1'))
      await gateway.message(staff, JSON.stringify({ type: 'auth', token: 'staff-later' }))
      staff.sent.length = 0

      await gateway.message(admin, create('c2'))
      expect(staff.sent).toEqual([expect.objectContaining({ type: 'state', module: 'fest' })])
    })

    it('the reset fan-out skips expired sockets', async () => {
      const admin = await connect('admin-later')
      const staff = await connect('staff-token')
      clock = EXP * 1000

      await gateway.message(admin, cmd('x1', 'admin', 'ResetModule', { module: 'fest' }))
      expect(admin.sent.slice(1).map(m => m.module)).toEqual(['crew', 'fest'])
      expect(staff.sent).toEqual([EXPIRED])
    })

    it('an expired command sender is forgotten: expired notice, then unauthenticated ack', async () => {
      const staff = await connect('staff-token')
      const admin = await connect('admin-later')
      clock = EXP * 1000

      await gateway.message(staff, create('c1'))
      expect(staff.sent).toEqual([EXPIRED, { id: 'c1', ok: false, error: 'unauthenticated' }])
      expect(staff.data.identity).toBeNull()

      await gateway.message(admin, create('c2'))
      expect(staff.sent).toHaveLength(2)
    })
  })

  describe('internal failures', () => {
    it('a throwing resetModule answers internal without leaking details', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {})
      const failing = new ConnectionGateway({
        verifier, dispatcher, now: () => clock, timers,
        resetModule: async () => { throw new Error('disk full secret-token') },
      })
      const admin = fakeWs()
      failing.open(admin)
      await failing.message(admin, JSON.stringify({ type: 'auth', token: 'admin-token' }))
      admin.sent.length = 0

      await failing.message(admin, cmd('x1', 'admin', 'ResetModule', { module: 'fest' }))

      expect(admin.sent).toEqual([{ id: 'x1', ok: false, error: 'internal' }])
      expect(JSON.stringify(error.mock.calls)).not.toContain('secret-token')
      error.mockRestore()
    })

    it('passes the identified actor (sub and role) to the dispatcher', async () => {
      const staff = await connect('u1-staff-token')
      const spy = vi.spyOn(dispatcher, 'handle')
      await gateway.message(staff, cmd('r9', 'fest', 'RegisterToActivity', { activityId: 'a', slotId: 's', registrationId: 'reg-1', personName: 'Alice' }))
      expect(spy).toHaveBeenCalledTimes(1)
      expect(spy.mock.calls[0][3]).toEqual({ id: 'u-1', role: 'staff' })
    })

  it('a throwing dispatcher answers internal', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.spyOn(dispatcher, 'handle').mockRejectedValue(new Error('boom'))
      const admin = await connect('admin-token')

      await gateway.message(admin, cmd('c1', 'fest', 'CreateActivity', { name: 'Quiz', location: null }))

      expect(admin.sent).toEqual([{ id: 'c1', ok: false, error: 'internal' }])
      error.mockRestore()
    })
  })

  it('an auth sent while another is in flight is ignored: the first one decides', async () => {
    const admin = await connect('admin-token')
    const ws = await connect()
    const spy = vi.spyOn(verifier, 'verify')
    const first = gateway.message(ws, JSON.stringify({ type: 'auth', token: 'deferred-1' }))
    const second = gateway.message(ws, JSON.stringify({ type: 'auth', token: 'deferred-2' }))
    await second
    expect(spy).toHaveBeenCalledTimes(1)
    expect(verifier.deferred.has('deferred-2')).toBe(false)

    verifier.deferred.get('deferred-1')!.reject(new Error('bad signature'))
    await first

    expect(ws.sent).toEqual([{ type: 'auth', ok: false, error: 'invalid-token' }])
    expect(ws.data.identity).toBeNull()
    await gateway.message(admin, cmd('c1', 'fest', 'CreateActivity', { name: 'Quiz', location: null }))
    expect(ws.sent).toHaveLength(1)
  })

  it('close removes the connection from broadcasts', async () => {
    const admin = await connect('admin-token')
    const staff = await connect('staff-token')
    gateway.close(staff)
    await gateway.message(admin, cmd('c1', 'fest', 'CreateActivity', { name: 'Quiz', location: null }))
    expect(staff.sent).toEqual([])
  })

  describe('pre-auth limits', () => {
    const auth = (token: string) => JSON.stringify({ type: 'auth', token })

    it('caps WebSocket messages at 64 KiB, and server.ts applies the limit', () => {
      expect(WEBSOCKET_LIMITS.maxPayloadLength).toBe(64 * 1024)
      const server = readFileSync(join(__dirname, 'server.ts'), 'utf8')
      expect(server).toMatch(/websocket:\s*\{\s*\.\.\.WEBSOCKET_LIMITS,/)
    })

    it('arms a 10 s auth deadline on open', () => {
      gateway.open(fakeWs())
      expect(AUTH_DEADLINE_MS).toBe(10_000)
      expect(timers.timers.map(t => t.ms)).toEqual([10_000])
    })

    it('closes a socket still unauthenticated at the deadline', async () => {
      const ws = await connect()
      await gateway.message(ws, auth('forged'))
      timers.fire()
      expect(ws.closed).toEqual({ code: 1008, reason: 'auth-timeout' })
    })

    it('a successful auth clears the deadline', async () => {
      const ws = await connect('staff-token')
      expect(timers.timers[0].cleared).toBe(true)
      timers.fire()
      expect(ws.closed).toBeNull()
    })

    it('close clears the deadline', async () => {
      const ws = await connect()
      gateway.close(ws)
      expect(timers.timers[0].cleared).toBe(true)
    })

    it('closes the socket after 5 failed auth attempts, not before', async () => {
      expect(MAX_FAILED_AUTH_ATTEMPTS).toBe(5)
      const ws = await connect()
      for (let i = 0; i < 4; i++) await gateway.message(ws, auth('forged'))
      expect(ws.closed).toBeNull()
      await gateway.message(ws, auth('norole-token'))
      expect(ws.sent).toHaveLength(5)
      expect(ws.closed).toEqual({ code: 1008, reason: 'too-many-auth-failures' })
    })

    it('50 concurrent auths on one socket reach the verifier once', async () => {
      const spy = vi.spyOn(verifier, 'verify')
      const ws = await connect()
      const all = Array.from({ length: 50 }, (_, i) => gateway.message(ws, auth(`deferred-${i}`)))
      expect(spy).toHaveBeenCalledTimes(1)
      verifier.deferred.get('deferred-0')!.reject(new Error('bad signature'))
      await Promise.all(all)
      expect(ws.sent).toEqual([{ type: 'auth', ok: false, error: 'invalid-token' }])
      // The socket is free again: the next attempt is verified and counted.
      await gateway.message(ws, auth('forged'))
      expect(spy).toHaveBeenCalledTimes(2)
    })

    it('counts an attempt when it starts: the 5th failure closes even with a slow verifier', async () => {
      const ws = await connect()
      for (let i = 0; i < 4; i++) await gateway.message(ws, auth('forged'))
      const fifth = gateway.message(ws, auth('deferred-5'))
      verifier.deferred.get('deferred-5')!.reject(new Error('bad signature'))
      await fifth
      expect(ws.closed).toEqual({ code: 1008, reason: 'too-many-auth-failures' })
    })

    it('a successful auth resets the failure count', async () => {
      const ws = await connect()
      for (let i = 0; i < 4; i++) await gateway.message(ws, auth('forged'))
      await gateway.message(ws, auth('staff-token'))
      for (let i = 0; i < 4; i++) await gateway.message(ws, auth('forged'))
      expect(ws.closed).toBeNull()
    })
  })
})
