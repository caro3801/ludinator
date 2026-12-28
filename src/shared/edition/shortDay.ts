/** 'samedi' -> 'Sam'; unknown names: first three letters, first capitalised. */
export function shortDay(day: string): string {
  return day.charAt(0).toUpperCase() + day.slice(1, 3).toLowerCase()
}
