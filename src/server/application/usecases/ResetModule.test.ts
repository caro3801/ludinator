import { describe, it, expect, beforeEach } from 'vitest'
import { ResetModule } from './ResetModule'
import { EventStore } from '../../EventStore'
import { CrewProjection } from '../../crew/CrewProjection'
import { FestProjection } from '../../fest/FestProjection'

describe('ResetModule', () => {
  let store: EventStore

  beforeEach(() => {
    store = new EventStore(':memory:')
    store.append({ id: '1', module: 'crew', type: 'VolunteerCreated', aggregateId: 'v1', payload: { id: 'v1', name: 'Léa' }, occurredAt: '2024-01-01T10:00:00.000Z' })
    store.append({ id: '2', module: 'crew', type: 'EditionDaysSet', aggregateId: null, payload: { dates: ['2026-07-04'] }, occurredAt: '2024-01-01T10:00:01.000Z' })
    store.append(
      { id: '3', module: 'fest', type: 'ActivityCreated', aggregateId: 'a1', payload: { id: 'a1', name: 'Quiz', slots: [] }, occurredAt: '2024-01-01T10:00:02.000Z' },
      { setNames: [{ registrationId: 'r-1', name: 'Tom' }] },
    )
  })

  it('records a ModuleResetInitiated event for the module', async () => {
    await new ResetModule(store).execute('crew')
    const resets = store.replayModule('admin')
    expect(resets).toHaveLength(1)
    expect(resets[0].type).toBe('ModuleResetInitiated')
    expect(resets[0].payload).toEqual({ module: 'crew' })
  })

  it('a crew reset keeps the crew events in the journal but the projection no longer sees them', async () => {
    await new ResetModule(store).execute('crew')
    expect(store.replayModule('crew')).toHaveLength(2)
    const state = new CrewProjection(store).rebuild()
    expect(state.volunteers).toEqual([])
    expect(state.editionDays).toEqual([])
  })

  it('a crew reset leaves Fest and the names intact', async () => {
    await new ResetModule(store).execute('crew')
    expect(new FestProjection(store).rebuild().activities).toHaveLength(1)
    expect(store.personNames().get('r-1')).toBe('Tom')
  })

  it('a fest reset keeps the fest events, hides them from the projection and erases the names', async () => {
    await new ResetModule(store).execute('fest')
    expect(store.replayModule('fest')).toHaveLength(1)
    expect(new FestProjection(store).rebuild().activities).toEqual([])
    expect(store.personNames().size).toBe(0)
    expect(new CrewProjection(store).rebuild().volunteers).toHaveLength(1)
  })

  it('events appended after a reset are projected', async () => {
    await new ResetModule(store).execute('crew')
    store.append({ id: '4', module: 'crew', type: 'VolunteerCreated', aggregateId: 'v2', payload: { id: 'v2', name: 'Paul' }, occurredAt: new Date(Date.now() + 1000).toISOString() })
    expect(new CrewProjection(store).rebuild().volunteers.map(v => v.name)).toEqual(['Paul'])
  })
})
