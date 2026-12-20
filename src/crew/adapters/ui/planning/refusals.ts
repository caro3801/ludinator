import { conflictingVolunteerId } from '../../../domain/errors/ConflictError'
import { isVolunteerNameRefusal } from '../../../domain/errors/volunteerNameRefusal'

const NOT_FOUND = "Cet élément n'existe plus."
const FALLBACK = 'Action impossible.'

/** Known refusals (domain, use cases, server, connection) and their French text, first match wins. */
const MESSAGES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^minVolunteers must be a positive integer$/, "Le minimum doit être un nombre entier d'au moins 1."],
  [/^startTime must be before endTime$/, "L'heure de fin doit suivre l'heure de début."],
  [/^Presence range: from must be before to$/, "L'heure de fin doit suivre l'heure de début."],
  [/^day is required$/i, 'Indique le jour.'],
  [/^(startTime|endTime) must be HH:MM$/, 'Heure invalide.'],
  [/^Presence range times must be HH:MM$/, 'Heure invalide.'],
  [/^already assigned$/, 'Déjà affecté·e à ce créneau.'],
  [/^location must be at most \d+ characters$/, 'Le lieu ne doit pas dépasser 120 caractères.'],
  [/^(Post|Volunteer) name must not be empty$/, 'Le nom est obligatoire.'],
  [/ not found(: |$)/i, NOT_FOUND],
  [/^No schedule found$/, NOT_FOUND],
  [/^connection-lost$/, 'Connexion perdue, réessaie.'],
]

/** Messages the domain already writes in French: shown as they are (volunteer-name refusals included). */
const FRENCH: readonly RegExp[] = [
  /^Date invalide$/,
  /^Deux jours portent le même nom$/,
  /^Ce jour ne fait pas partie du festival\.$/,
  /^Indique d'abord les jours du festival\.$/,
  /^Ce jour a encore \d+ créneaux? : supprime-les ou déplace-les d'abord\.$/,
]

/** The raw refusal text (the server's error code or domain message). */
export function rawRefusal(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/**
 * French text for a refused command; null for « forbidden », which the shell already announces.
 * Unknown refusals become « Action impossible. » so no English or raw code reaches the screen.
 */
export function refusalMessage(err: unknown): string | null {
  const raw = rawRefusal(err)
  if (raw === 'forbidden') return null
  if (conflictingVolunteerId(raw) !== null) return 'Ce bénévole serait sur deux créneaux en même temps.'
  if (isVolunteerNameRefusal(raw) || FRENCH.some(pattern => pattern.test(raw))) return raw
  return MESSAGES.find(([pattern]) => pattern.test(raw))?.[1] ?? FALLBACK
}
