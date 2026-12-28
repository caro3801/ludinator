import { withReason } from '../../../shared/text/withReason'

const FRENCH: readonly RegExp[] = [
  /^Indique d'abord les jours du festival\.$/,
  /^Ce jour ne fait pas partie du festival\.$/,
  /^Ce jour a encore \d+ créneaux? : supprime-les ou déplace-les d'abord\.$/,
  /^Date invalide$/,
  /^Deux jours portent le même nom$/,
]

const MESSAGES: ReadonlyArray<readonly [RegExp, string]> = [
  // Entry rules first: the generic « not found » rule below would catch « Entry not found ».
  [/^Entry recorded before the last reset/, "Saisie d'avant la réinitialisation, ignorée."],
  [/^Entry not found/, "Cette saisie n'existe plus."],
  [/^An entry counts at least one person/, 'Ajoute au moins une personne.'],
  [/^Registrations changed/i, "Les inscriptions ont changé entre-temps."],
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
  if (/^Entry already exists/.test(raw)) return null
  if (FRENCH.some(pattern => pattern.test(raw))) return raw
  return MESSAGES.find(([pattern]) => pattern.test(raw))?.[1] ?? 'Action impossible.'
}

/**
 * French message for a refused registration, naming the person: « Léa non inscrit·e : cet élément n'existe plus. ».
 * Without a name, the plain refusal message; null when the refusal needs no message of its own.
 */
export function registrationRefusalMessage(personName: string | null, err: unknown): string | null {
  return namedRefusal(personName, 'inscrit·e', err)
}

const CHANGE_OUTCOME = { cancel: 'désinscrit·e', update: 'corrigé·e' } as const

/**
 * French message for a refused cancellation or correction, naming the person: « Noé non désinscrit·e : … »,
 * « Noé non corrigé·e : … ». Without a name, the plain refusal message; null when it needs no message.
 */
export function changeRefusalMessage(kind: keyof typeof CHANGE_OUTCOME, personName: string | null, err: unknown): string | null {
  return namedRefusal(personName, CHANGE_OUTCOME[kind], err)
}

function namedRefusal(personName: string | null, outcome: string, err: unknown): string | null {
  const reason = festRefusalMessage(err)
  const name = personName?.trim() ?? ''
  if (reason === null || name === '') return reason
  return withReason(`${name} non ${outcome}`, reason)
}
