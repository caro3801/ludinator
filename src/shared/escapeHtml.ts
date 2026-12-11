const ENTITIES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

/**
 * Escapes a value for an HTML template string (text content or a quoted attribute).
 * Every piece of state data (names, labels, ids, days, times) interpolated into
 * `innerHTML` must go through this: staff can write registration names.
 */
export function escapeHtml(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  return String(value).replace(/[&<>"']/g, c => ENTITIES[c])
}
