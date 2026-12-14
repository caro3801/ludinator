import { BadRequestError } from '../BadRequestError'
import { MAX_REGISTRATION_NAME_LENGTH } from '../../fest/domain/model/Registration'

/** The domain's bound, checked here before the payload reaches it. */
export const MAX_PERSON_NAME_LENGTH = MAX_REGISTRATION_NAME_LENGTH

type Rule = (value: unknown) => boolean

const id: Rule = value => typeof value === 'string'
/** Ids chosen by the client: a non-empty string. */
const clientId: Rule = value => typeof value === 'string' && value.trim() !== ''
const count: Rule = value => typeof value === 'number' && Number.isInteger(value) && value >= 0
/** A capacity bound: a number or null (the range is the domain's rule). */
const limit: Rule = value => value === null || typeof value === 'number'
const ids: Rule = value => Array.isArray(value) && value.every(v => typeof v === 'string')
const text: Rule = value => typeof value === 'string'
const textOrNull: Rule = value => value === null || typeof value === 'string'
/** Trimmed first, like the domain: 1 to MAX_PERSON_NAME_LENGTH characters. */
const personName: Rule = value => {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  return trimmed !== '' && trimmed.length <= MAX_PERSON_NAME_LENGTH
}

/**
 * Payload shape of the Fest actions checked at runtime (staff actions, and the admin slot and location edits). Staff input reaches every admin's screen,
 * so it is checked at runtime before reaching the domain.
 */
const SHAPES: Readonly<Record<string, Readonly<Record<string, Rule>>>> = {
  UpdateActivityLocation: { activityId: id, location: textOrNull },
  UpdateSlotInActivity: { activityId: id, slotId: id, day: text, startTime: text, endTime: text, min: limit, max: limit },
  /** `registrationIds`: those the admin saw when deciding the deletion (a late replay must not take others). */
  RemoveSlotFromActivity: { activityId: id, slotId: id, registrationIds: ids },
  DeleteActivity: { activityId: id, registrationIds: ids },
  RegisterToActivity: { activityId: id, slotId: id, registrationId: clientId, personName },
  CancelRegistration: { activityId: id, slotId: id, registrationId: id },
  UpdateRegistration: { activityId: id, slotId: id, registrationId: id, personName },
  RecordSubCounterEntries: { subCounterId: id, adults: count, children: count, families: count },
  UpdateSubCounterBatch: { subCounterId: id, batchId: id, adults: count, children: count, families: count },
  DeleteSubCounterBatch: { subCounterId: id, batchId: id },
  /** `recordedAt`: time of the click on the phone, ms since the epoch (the range is the domain's rule). */
  RecordEntry: { entryId: clientId, adults: count, children: count, recordedAt: count },
  CorrectEntry: { entryId: clientId, adults: count, children: count },
  DeleteEntry: { entryId: clientId },
}

/** Throws BadRequestError when the payload of a staff-runnable action is malformed. */
export function validateFestPayload(action: string, payload: unknown): void {
  if (!Object.hasOwn(SHAPES, action)) return
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) throw new BadRequestError()
  const fields = payload as Record<string, unknown>
  for (const [field, valid] of Object.entries(SHAPES[action])) {
    if (!valid(fields[field])) throw new BadRequestError()
  }
}
