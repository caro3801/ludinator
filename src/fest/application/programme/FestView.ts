export interface RegistrationView {
  id: string
  personName: string | null
  waitlisted: boolean
  rank: number | null
  promotedAt: string | null
}

export interface SlotView {
  id: string
  activityId: string
  day: string
  startTime: string
  endTime: string
  min: number | null
  max: number | null
  registeredCount: number
  waitlistCount: number
  registrations: RegistrationView[]
}

export interface ActivityView {
  id: string
  name: string
  location: string | null
  slots: SlotView[]
}

/** One group let in at the entrance; `recordedAt` is the click time (ms since the epoch). */
export interface EntryView {
  id: string
  adults: number
  children: number
  recordedAt: number
}

/** Typed projected `fest` state (mirrors the server projection without importing it). */
export interface FestView {
  activities: ActivityView[]
  entries: EntryView[]
}

type Raw = Record<string, unknown>

const asNumberOrNull = (value: unknown): number | null => (typeof value === 'number' ? value : null)
const asString = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback)
const asNumber = (value: unknown): number => (typeof value === 'number' ? value : 0)

function toRegistration(raw: Raw): RegistrationView {
  return {
    id: asString(raw.id),
    personName: typeof raw.personName === 'string' ? raw.personName : null,
    waitlisted: raw.waitlisted === true,
    rank: asNumberOrNull(raw.rank),
    promotedAt: typeof raw.promotedAt === 'string' ? raw.promotedAt : null,
  }
}

function toSlot(raw: Raw, activityId: string): SlotView {
  const window = (raw.window ?? {}) as Raw
  const registrations = (Array.isArray(raw.registrations) ? raw.registrations as Raw[] : []).map(toRegistration)
  const waitlistFallback = registrations.filter(r => r.waitlisted).length
  const waitlistCount = asNumberOrNull(raw.waitlistCount) ?? waitlistFallback
  return {
    id: asString(raw.id),
    activityId: asString(raw.activityId, activityId),
    day: asString(raw.day ?? window.day),
    startTime: asString(raw.startTime ?? window.startTime),
    endTime: asString(raw.endTime ?? window.endTime),
    min: asNumberOrNull(raw.min ?? raw.minParticipants),
    max: asNumberOrNull(raw.max ?? raw.maxParticipants),
    registeredCount: asNumberOrNull(raw.registeredCount) ?? registrations.length - waitlistFallback,
    waitlistCount,
    registrations,
  }
}

function toEntry(raw: Raw): EntryView {
  return { id: asString(raw.id), adults: asNumber(raw.adults), children: asNumber(raw.children), recordedAt: asNumber(raw.recordedAt) }
}

/** Completes the fields missing from states projected from old logs. */
export function toFestView(data: unknown): FestView {
  const raw = (data ?? {}) as Raw
  const activities = (Array.isArray(raw.activities) ? raw.activities as Raw[] : []).map((a): ActivityView => {
    const id = asString(a.id)
    return {
      id,
      name: asString(a.name),
      location: typeof a.location === 'string' ? a.location : null,
      slots: (Array.isArray(a.slots) ? a.slots as Raw[] : []).map(s => toSlot(s, id)),
    }
  })
  const entries = (Array.isArray(raw.entries) ? raw.entries as unknown[] : [])
    .filter((e): e is Raw => typeof e === 'object' && e !== null)
    .map(toEntry)
  return { activities, entries }
}
