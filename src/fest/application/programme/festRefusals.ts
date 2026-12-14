const FRENCH: readonly RegExp[] = [
  /^Indique d'abord les jours du festival\.$/,
  /^Ce jour ne fait pas partie du festival\.$/,
  /^Ce jour a encore \d+ créneaux? : supprime-les ou déplace-les d'abord\.$/,
  /^Date invalide$/,
  /^Deux jours portent le même nom$/,
]

const MESSAGES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^Registrations changed/i, "Les inscriptions ont changé entre-temps : rien n'a été supprimé."],
  [/max below registered count/i, 'Le maximum ne peut pas être inférieur au nombre d\'inscrit·es.'],
  [/ not found(: |$)|^not found/i, 'Cet élément n\'existe plus.'],
  [/^offline$/, 'Hors ligne : réessaie une fois reconnecté·e.'],
  [/^connection-lost$/, 'Connexion perdue, réessaie.'],
]

/** French message for a refused Fest command; null when the refusal needs no message of its own. */
export function festRefusalMessage(err: unknown): string | null {
  const raw = err instanceof Error ? err.message : String(err)
  if (raw === 'forbidden') return null
  if (/^Registration already exists/i.test(raw)) return null
  if (FRENCH.some(pattern => pattern.test(raw))) return raw
  return MESSAGES.find(([pattern]) => pattern.test(raw))?.[1] ?? 'Action impossible.'
}
