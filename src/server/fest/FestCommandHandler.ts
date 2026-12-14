import { CreateActivity } from '../../fest/application/usecases/CreateActivity'
import { UpdateActivityName } from '../../fest/application/usecases/UpdateActivityName'
import { DeleteActivity } from '../../fest/application/usecases/DeleteActivity'
import { UpdateActivityLocation } from '../../fest/application/usecases/UpdateActivityLocation'
import { UpdateSlotInActivity } from '../../fest/application/usecases/UpdateSlotInActivity'
import { RemoveSlotFromActivity } from '../../fest/application/usecases/RemoveSlotFromActivity'
import { ErasePersonNames } from '../../fest/application/usecases/ErasePersonNames'
import { AddSlotToActivity } from '../../fest/application/usecases/AddSlotToActivity'
import { RegisterToActivity } from '../../fest/application/usecases/RegisterToActivity'
import { CancelRegistration } from '../../fest/application/usecases/CancelRegistration'
import { UpdateRegistration } from '../../fest/application/usecases/UpdateRegistration'
import { AddSubCounter } from '../../fest/application/usecases/AddSubCounter'
import { RemoveSubCounter } from '../../fest/application/usecases/RemoveSubCounter'
import { RecordSubCounterEntries } from '../../fest/application/usecases/RecordSubCounterEntries'
import { UpdateSubCounterBatch } from '../../fest/application/usecases/UpdateSubCounterBatch'
import { DeleteSubCounterBatch } from '../../fest/application/usecases/DeleteSubCounterBatch'
import { FestProjection } from './FestProjection'
import { validateFestPayload } from './festPayloads'
import { CURRENT_EDITION } from '../../shared/edition'
import { ActivityId, FestSlotId, EntryId, RegistrationId, EditionId } from '../../shared/types'
import type { Actor } from '../auth/domain/Actor'
import type { EventEffects } from '../EventStore'
import { ValidationError } from '../../fest/domain/errors/ValidationError'

const EDITION_ID: EditionId = CURRENT_EDITION.id

interface TimeWindow {
  day: string
  startTime: string
  endTime: string
}

interface Slot {
  id: FestSlotId
  activityId: ActivityId
  window: TimeWindow
  minParticipants: number | null
  maxParticipants: number | null
  registrations: Registration[]
}

interface Activity {
  id: ActivityId
  name: string
  location: string | null
  slots: Slot[]
}

interface Registration {
  id: RegistrationId
}

interface Batch {
  id: string
  adults: number
  children: number
  families: number
  timestamp: number
}

interface SubCounter {
  id: string
  label: string
  batches: Batch[]
}

interface EntryLog {
  id: EntryId
  editionId: string
  subCounters: SubCounter[]
}

interface FestState {
  activities: Activity[]
  entryLog: EntryLog | null
}

type FestDomainEvent = {
  type: string
  module: string
  aggregateId: string | null
  payload: unknown
  occurredAt: string
  /** Names registry changes, applied with the event in one transaction (never in the payload). */
  effects?: EventEffects
}

type CreateActivityPayload = { name: string; location?: string | null }
type UpdateActivityLocationPayload = { activityId: ActivityId; location: string | null }
type UpdateSlotInActivityPayload = { activityId: ActivityId; slotId: FestSlotId; day: string; startTime: string; endTime: string; min: number | null; max: number | null }
type RemoveSlotFromActivityPayload = { activityId: ActivityId; slotId: FestSlotId; registrationIds: RegistrationId[] }
type UpdateActivityNamePayload = { activityId: ActivityId; name: string }
type DeleteActivityPayload = { activityId: ActivityId; registrationIds: RegistrationId[] }
type AddSlotToActivityPayload = { activityId: ActivityId; day: string; startTime: string; endTime: string; min?: number | null; max?: number | null }
type RegisterToActivityPayload = { activityId: ActivityId; slotId: FestSlotId; registrationId: RegistrationId; personName: string }
type CancelRegistrationPayload = { activityId: ActivityId; slotId: FestSlotId; registrationId: RegistrationId }
type UpdateRegistrationPayload = { activityId: ActivityId; slotId: FestSlotId; registrationId: RegistrationId; personName: string }
type AddSubCounterPayload = { label: string }
type RemoveSubCounterPayload = { subCounterId: string }
type RecordSubCounterEntriesPayload = { subCounterId: string; adults: number; children: number; families: number }
type UpdateSubCounterBatchPayload = { subCounterId: string; batchId: string; adults: number; children: number; families: number }
type DeleteSubCounterBatchPayload = { subCounterId: string; batchId: string }

/**
 * Handles commands for the Fest module
 */
/** Every action this handler accepts; PERMISSIONS must list each one. */
export const FEST_ACTIONS = [
  'CreateActivity',
  'UpdateActivityName',
  'DeleteActivity',
  'AddSlotToActivity',
  'UpdateActivityLocation',
  'UpdateSlotInActivity',
  'RemoveSlotFromActivity',
  'ErasePersonNames',
  'RegisterToActivity',
  'CancelRegistration',
  'UpdateRegistration',
  'AddSubCounter',
  'RemoveSubCounter',
  'RecordSubCounterEntries',
  'UpdateSubCounterBatch',
  'DeleteSubCounterBatch',
] as const

export class FestCommandHandler {
  readonly #projection: FestProjection

  readonly #crew: { editionDays(): readonly string[] }

  /** Time of the command (promotions are stamped with it); injected for tests. */
  readonly #now: () => string

  constructor(projection: FestProjection, crew: { editionDays(): readonly string[] }, now: () => string = () => new Date().toISOString()) {
    this.#projection = projection
    this.#crew = crew
    this.#now = now
  }

  /**
   * Execute a command and return the domain event
   */
  execute(action: string, payload: unknown, _actor: Actor): FestDomainEvent {
    validateFestPayload(action, payload)
    const state = this.#projection.rebuild() as FestState

    switch (action) {
      case 'CreateActivity':
        return new CreateActivity().execute(payload as CreateActivityPayload)

      case 'UpdateActivityLocation': {
        const p = payload as UpdateActivityLocationPayload
        const activity = state.activities.find((a) => a.id === p.activityId)
        if (!activity) throw new Error(`Activity not found: ${p.activityId}`)
        return new UpdateActivityLocation().execute({ activity, location: p.location })
      }

      case 'UpdateSlotInActivity': {
        const p = payload as UpdateSlotInActivityPayload
        const activity = state.activities.find((a) => a.id === p.activityId)
        if (!activity) throw new Error(`Activity not found: ${p.activityId}`)
        return new UpdateSlotInActivity().execute({
          activity, slotId: p.slotId, day: p.day, startTime: p.startTime, endTime: p.endTime,
          min: p.min, max: p.max, editionDays: this.#crew.editionDays(), now: this.#now(),
        })
      }

      case 'RemoveSlotFromActivity': {
        const p = payload as RemoveSlotFromActivityPayload
        const activity = state.activities.find((a) => a.id === p.activityId)
        if (!activity) throw new Error(`Activity not found: ${p.activityId}`)
        const { event, registrationIds } = new RemoveSlotFromActivity().execute({ activity, slotId: p.slotId, expectedRegistrationIds: p.registrationIds })
        return { ...event, effects: { deleteNames: registrationIds } }
      }

      case 'ErasePersonNames':
        return { ...new ErasePersonNames().execute(), effects: { eraseNames: true } }

      case 'UpdateActivityName': {
        const p = payload as UpdateActivityNamePayload
        const activity = state.activities.find((a) => a.id === p.activityId)
        if (!activity) throw new Error(`Activity not found: ${p.activityId}`)
        return new UpdateActivityName().execute({ activity, name: p.name })
      }

      case 'DeleteActivity': {
        const p = payload as DeleteActivityPayload
        const activity = state.activities.find((a) => a.id === p.activityId)
        if (!activity) throw new Error(`Activity not found: ${p.activityId}`)
        const { event, registrationIds } = new DeleteActivity().execute({ activity, expectedRegistrationIds: p.registrationIds })
        return { ...event, effects: { deleteNames: registrationIds } }
      }

      case 'AddSlotToActivity': {
        const p = payload as AddSlotToActivityPayload
        const activity = state.activities.find((a) => a.id === p.activityId)
        if (!activity) throw new Error(`Activity not found: ${p.activityId}`)
        return new AddSlotToActivity().execute({ activity, day: p.day, startTime: p.startTime, endTime: p.endTime, min: p.min ?? null, max: p.max ?? null, editionDays: this.#crew.editionDays() })
      }

      case 'RegisterToActivity': {
        const p = payload as RegisterToActivityPayload
        const activity = state.activities.find((a) => a.id === p.activityId)
        if (!activity) throw new Error(`Activity not found: ${p.activityId}`)
        // The names registry is keyed by registration id: an id is unique across all activities.
        if (state.activities.some((a) => a.slots.some((s) => s.registrations.some((r) => r.id === p.registrationId)))) {
          throw new ValidationError('Registration already exists')
        }
        const event = new RegisterToActivity().execute({ activity, slotId: p.slotId, registrationId: p.registrationId, personName: p.personName })
        return { ...event, effects: { setNames: [{ registrationId: p.registrationId, name: p.personName.trim() }] } }
      }

      case 'CancelRegistration': {
        const p = payload as CancelRegistrationPayload
        const activity = state.activities.find((a) => a.id === p.activityId)
        if (!activity) throw new Error(`Activity not found: ${p.activityId}`)
        const event = new CancelRegistration().execute({ activity, slotId: p.slotId, registrationId: p.registrationId, now: this.#now() })
        return { ...event, effects: { deleteNames: [p.registrationId] } }
      }

      case 'UpdateRegistration': {
        const p = payload as UpdateRegistrationPayload
        const activity = state.activities.find((a) => a.id === p.activityId)
        if (!activity) throw new Error(`Activity not found: ${p.activityId}`)
        const event = new UpdateRegistration().execute({ activity, slotId: p.slotId, registrationId: p.registrationId, personName: p.personName })
        return { ...event, effects: { setNames: [{ registrationId: p.registrationId, name: p.personName.trim() }] } }
      }

      case 'AddSubCounter':
        return new AddSubCounter().execute({ entryLog: state.entryLog, label: (payload as AddSubCounterPayload).label, editionId: EDITION_ID })

      case 'RemoveSubCounter': {
        if (!state.entryLog) throw new Error('No entry log found')
        return new RemoveSubCounter().execute({ entryLog: state.entryLog, subCounterId: (payload as RemoveSubCounterPayload).subCounterId })
      }

      case 'RecordSubCounterEntries': {
        if (!state.entryLog) throw new Error('No entry log found')
        const p = payload as RecordSubCounterEntriesPayload
        return new RecordSubCounterEntries().execute({ entryLog: state.entryLog, subCounterId: p.subCounterId, adults: p.adults, children: p.children, families: p.families })
      }

      case 'UpdateSubCounterBatch': {
        if (!state.entryLog) throw new Error('No entry log found')
        const p = payload as UpdateSubCounterBatchPayload
        return new UpdateSubCounterBatch().execute({ entryLog: state.entryLog, subCounterId: p.subCounterId, batchId: p.batchId, adults: p.adults, children: p.children, families: p.families })
      }

      case 'DeleteSubCounterBatch': {
        if (!state.entryLog) throw new Error('No entry log found')
        const p = payload as DeleteSubCounterBatchPayload
        return new DeleteSubCounterBatch().execute({ entryLog: state.entryLog, subCounterId: p.subCounterId, batchId: p.batchId })
      }

      default:
        throw new Error(`Unknown action: ${action}`)
    }
  }
}
