import { normalizeName } from '../../domain/accounts/normalizeName'

export interface BulkAddPreview { toCreate: string[]; duplicates: number; blankLines: number; summary: string }

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}

/** One volunteer name per line; duplicates (existing or earlier line) compare on the normalized name. */
export function parseVolunteerList(text: string, existingNames: readonly string[]): BulkAddPreview {
  const seen = new Set(existingNames.map(normalizeName))
  const toCreate: string[] = []
  let duplicates = 0
  let blankLines = 0
  const lines = text.split(/\r?\n/)
  // An empty text, or the empty last line a trailing newline leaves, is not a blank line.
  if (lines.at(-1) === '') lines.pop()
  for (const line of lines) {
    const name = line.trim()
    if (name === '') { blankLines++; continue }
    const key = normalizeName(name)
    if (seen.has(key)) { duplicates++; continue }
    seen.add(key)
    toCreate.push(name)
  }
  const parts: string[] = []
  if (toCreate.length > 0) parts.push(plural(toCreate.length, 'nouveau', 'nouveaux'))
  if (duplicates > 0) parts.push(plural(duplicates, 'déjà présent', 'déjà présents'))
  if (blankLines > 0) parts.push(plural(blankLines, 'ligne vide', 'lignes vides'))
  return { toCreate, duplicates, blankLines, summary: parts.length > 0 ? parts.join(', ') : 'Rien à ajouter' }
}
