import { conflictingVolunteerId } from '../../domain/errors/ConflictError'

const FALLBACK = "Le changement n'a pas pu être enregistré."

/** French text of a refused or failed "Mes créneaux" command (texts specific to this screen). */
export function mySlotsErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error)
  if (conflictingVolunteerId(raw) !== null) return 'Tu as déjà un créneau à ce moment-là.'
  switch (raw) {
    case 'slot-full': return 'Ce créneau est maintenant complet.'
    case 'forbidden': return "Ton compte n'est pas encore relié à un bénévole."
    case 'offline': return 'Hors ligne : reconnecte-toi pour modifier tes créneaux.'
    case 'connection-lost': return 'Connexion perdue : vérifie tes créneaux une fois reconnecté·e.'
    default: return FALLBACK
  }
}
