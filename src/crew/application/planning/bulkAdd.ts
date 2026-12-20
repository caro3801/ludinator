import { normalizeName } from '../../../shared/text/normalizeName'
import { MAX_PERSON_NAME_LENGTH } from '../../../shared/text/personName'

/** A line whose name is over the limit: never sent, flagged in the preview (line counted from 1). */
export interface TooLongLine { line: number; name: string }

export interface BulkAddPreview {
  toCreate: string[]
  duplicates: number
  blankLines: number
  tooLong: TooLongLine[]
  summary: string
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}

/** Same length rule as VolunteerName: measured after trimming and collapsing runs of spaces. */
function isTooLong(name: string): boolean {
  return name.replace(/\s+/g, ' ').length > MAX_PERSON_NAME_LENGTH
}

/** One volunteer name per line; duplicates (existing or earlier line) compare on the normalized name. */
export function parseVolunteerList(text: string, existingNames: readonly string[]): BulkAddPreview {
  const seen = new Set(existingNames.map(normalizeName))
  const toCreate: string[] = []
  const tooLong: TooLongLine[] = []
  let duplicates = 0
  let blankLines = 0
  const lines = text.split(/\r?\n/)
  // An empty text, or the empty last line a trailing newline leaves, is not a blank line.
  if (lines.at(-1) === '') lines.pop()
  lines.forEach((line, index) => {
    const name = line.trim()
    if (name === '') { blankLines++; return }
    if (isTooLong(name)) { tooLong.push({ line: index + 1, name }); return }
    const key = normalizeName(name)
    if (seen.has(key)) { duplicates++; return }
    seen.add(key)
    toCreate.push(name)
  })
  const parts: string[] = []
  if (toCreate.length > 0) parts.push(plural(toCreate.length, 'nouveau', 'nouveaux'))
  if (duplicates > 0) parts.push(plural(duplicates, 'déjà présent', 'déjà présents'))
  if (tooLong.length > 0) parts.push(plural(tooLong.length, 'nom trop long', 'noms trop longs'))
  if (blankLines > 0) parts.push(plural(blankLines, 'ligne vide', 'lignes vides'))
  return { toCreate, duplicates, blankLines, tooLong, summary: parts.length > 0 ? parts.join(', ') : 'Rien à ajouter' }
}
