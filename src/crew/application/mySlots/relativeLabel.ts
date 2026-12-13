const DAY_NAMES = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'] as const
const MINUTE = 60_000

function clock(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

/** Calendar day number in local time (DST-safe: built from the local date parts). */
function dayNumber(date: Date): number {
  return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000)
}

/** « En cours · jusqu'à 20:00 », « Dans 20 min », « Dans 2 h 15 », « Demain 12:00 », « Dimanche 12:00 ». */
export function relativeLabel(start: Date, end: Date, now: Date): string {
  if (start <= now && now < end) return `En cours · jusqu'à ${clock(end)}`
  const minutes = Math.ceil((start.getTime() - now.getTime()) / MINUTE)
  if (minutes < 60) return `Dans ${minutes} min`
  const dayGap = dayNumber(start) - dayNumber(now)
  if (dayGap === 0) {
    const hours = Math.floor(minutes / 60)
    const rest = minutes % 60
    return rest === 0 ? `Dans ${hours} h` : `Dans ${hours} h ${rest}`
  }
  if (dayGap === 1) return `Demain ${clock(start)}`
  return `${DAY_NAMES[start.getDay()]} ${clock(start)}`
}
