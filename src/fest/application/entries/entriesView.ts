import type { EntryView } from '../programme/FestView'
import { isValidEntryGroup } from '../../domain/model/Entry'

/** A command of the offline queue, as the connection lists it (structural: no client import here). */
export interface QueuedEntryCommand {
  module: string
  action: string
  payload: unknown
}

/** One of the latest entries of the whole entrance, as the counter shows it. */
export interface LatestEntry {
  id: string
  /** Local click time, « 14:32 ». */
  time: string
  /** « 2 adultes, 1 enfant », « 1 adulte », « 3 enfants ». */
  label: string
  adults: number
  children: number
  /** Recorded on this device and not in the projected state yet. */
  queued: boolean
}

export interface EntriesView {
  total: number
  adults: number
  children: number
  latest: LatestEntry[]
}

const LATEST_COUNT = 3

type Raw = Record<string, unknown>
interface Overlaid extends EntryView { queued: boolean }

const isTime = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0
/** The same rule as the domain (0 to 99 each, at least one person): a queued command the server would refuse never counts. */
const isGroup = (payload: Raw): payload is Raw & { adults: number; children: number } =>
  typeof payload.adults === 'number' && typeof payload.children === 'number' && isValidEntryGroup(payload.adults, payload.children)
const asPayload = (command: QueuedEntryCommand): Raw | null =>
  typeof command.payload === 'object' && command.payload !== null ? command.payload as Raw : null
const entryIdOf = (payload: Raw): string | null =>
  typeof payload.entryId === 'string' && payload.entryId !== '' ? payload.entryId : null

const pad = (n: number): string => String(n).padStart(2, '0')
const localTime = (ms: number): string => {
  const date = new Date(ms)
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}
const plural = (n: number, word: string): string => `${n} ${word}${n > 1 ? 's' : ''}`

/** « 2 adultes, 1 enfant », « 1 adulte », « 3 enfants »: a zero part is left out. */
function entryLabel(adults: number, children: number): string {
  const parts = [adults > 0 ? plural(adults, 'adulte') : null, children > 0 ? plural(children, 'enfant') : null]
  return parts.filter((p): p is string => p !== null).join(', ')
}

/** Lays the queued entry commands, in queue order, over the projected entries. */
function overlay(entries: readonly EntryView[], queued: readonly QueuedEntryCommand[]): Map<string, Overlaid> {
  const byId = new Map<string, Overlaid>(entries.map(e => [e.id, { ...e, queued: false }]))
  for (const command of queued) {
    if (command.module !== 'fest') continue
    const payload = asPayload(command)
    const id = payload && entryIdOf(payload)
    if (!payload || !id) continue
    const current = byId.get(id)
    switch (command.action) {
      case 'RecordEntry':
        // Already in the state: the projection holds it, count it once.
        if (!current && isGroup(payload) && isTime(payload.recordedAt)) {
          byId.set(id, { id, adults: payload.adults, children: payload.children, recordedAt: payload.recordedAt, queued: true })
        }
        break
      case 'CorrectEntry':
        if (current && isGroup(payload)) {
          byId.set(id, { ...current, adults: payload.adults, children: payload.children })
        }
        break
      case 'DeleteEntry':
        byId.delete(id)
        break
    }
  }
  return byId
}

/**
 * The entry counter's read model: totals and the 3 latest entries of the whole entrance, with the
 * commands still queued on this device laid over the projected state and the pending deletions
 * (announced by a toast, not sent yet) taken out. The entry being corrected (`editing`) stays listed
 * after them while it exists, even once newer entries push it out of the 3 latest. Pure.
 */
export function entriesView(
  entries: readonly EntryView[],
  queued: readonly QueuedEntryCommand[],
  pendingDeletions: ReadonlySet<string>,
  editing: string | null = null,
): EntriesView {
  const visible = [...overlay(entries, queued).values()].filter(e => !pendingDeletions.has(e.id))
  const adults = visible.reduce((sum, e) => sum + e.adults, 0)
  const children = visible.reduce((sum, e) => sum + e.children, 0)
  const sorted = [...visible].sort((a, b) => b.recordedAt - a.recordedAt)
  const shown = sorted.slice(0, LATEST_COUNT)
  const edited = sorted.slice(LATEST_COUNT).find(e => e.id === editing)
  if (edited) shown.push(edited)
  const latest = shown
    .map(e => ({
      id: e.id, time: localTime(e.recordedAt), label: entryLabel(e.adults, e.children),
      adults: e.adults, children: e.children, queued: e.queued,
    }))
  return { total: adults + children, adults, children, latest }
}
