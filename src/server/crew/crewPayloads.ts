import { BadRequestError } from '../BadRequestError'

type Rule = (value: unknown) => boolean

const nonEmptyString: Rule = value => typeof value === 'string' && value !== ''
const string: Rule = value => typeof value === 'string'
const number: Rule = value => typeof value === 'number'
const optionalString: Rule = value => value === undefined || typeof value === 'string'

const presence: Rule = value => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const { kind, from, to } = value as Record<string, unknown>
  if (kind === 'absent' || kind === 'allDay') return true
  return kind === 'range' && typeof from === 'string' && typeof to === 'string'
}

const stringArray: Rule = value => Array.isArray(value) && value.every(item => typeof item === 'string')

/**
 * Payload shape of the account-link and presence actions, checked at runtime before reaching the domain.
 * Other crew actions are not listed.
 */
const SHAPES: Readonly<Record<string, Readonly<Record<string, Rule>>>> = {
  LinkAccount: { accountId: nonEmptyString, accountName: string, volunteerId: optionalString },
  UnlinkAccount: { accountId: nonEmptyString },
  UpdatePostLocation: { postId: nonEmptyString, location: string },
  UpdatePostMinVolunteers: { postId: nonEmptyString, minVolunteers: number },
  SetEditionDays: { dates: stringArray },
  TakeSlot: { slotId: nonEmptyString },
  LeaveSlot: { slotId: nonEmptyString },
  MoveToSlot: { fromSlotId: nonEmptyString, toSlotId: nonEmptyString },
  SetVolunteerPresence: { volunteerId: nonEmptyString, day: nonEmptyString, presence },
}

/** Throws BadRequestError when the payload of a listed crew action is malformed. */
export function validateCrewPayload(action: string, payload: unknown): void {
  if (!Object.hasOwn(SHAPES, action)) return
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) throw new BadRequestError()
  const fields = payload as Record<string, unknown>
  for (const [field, valid] of Object.entries(SHAPES[action])) {
    if (!valid(fields[field])) throw new BadRequestError()
  }
}
