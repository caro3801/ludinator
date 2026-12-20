/**
 * Comparison key of a person's name: accents (combining marks after NFD) and invisible characters
 * (format characters such as zero-width spaces) removed, spaces collapsed, lower case. Spacing marks
 * such as « · », « ^ » or « ¨ » are kept: « Jean·ne » is not « Jeanne ».
 */
export function normalizeName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\p{M}\p{Cf}]/gu, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
}
