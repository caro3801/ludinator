import { BadRequestError } from '../BadRequestError'

export const MAX_PERSON_NAME_LENGTH = 100

type Rule = (value: unknown) => boolean

const id: Rule = value => typeof value === 'string'
/** Ids chosen by the client: a non-empty string. */
const clientId: Rule = value => typeof value === 'string' && value.trim() !== ''
const count: Rule = value => typeof value === 'number' && Number.isInteger(value) && value >= 0
/** Trimmed first, like the domain: 1 to MAX_PERSON_NAME_LENGTH characters. */
const personName: Rule = value => {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  return trimmed !== '' && trimmed.length <= MAX_PERSON_NAME_LENGTH
}

/**
 * Payload shape of every Fest action staff may run. Staff input reaches every admin's screen,
 * so it is checked at runtime before reaching the domain. Admin-only actions are not listed.
 */
const SHAPES: Readonly<Record<string, Readonly<Record<string, Rule>>>> = {
  RegisterToActivity: { activityId: id, slotId: id, registrationId: clientId, personName },
  CancelRegistration: { activityId: id, slotId: id, registrationId: id },
  UpdateRegistration: { activityId: id, slotId: id, registrationId: id, personName },
  RecordSubCounterEntries: { subCounterId: id, adults: count, children: count, families: count },
  UpdateSubCounterBatch: { subCounterId: id, batchId: id, adults: count, children: count, families: count },
  DeleteSubCounterBatch: { subCounterId: id, batchId: id },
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
