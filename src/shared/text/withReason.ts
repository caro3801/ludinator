/** One sentence from an outcome and its reason: « Léa non inscrit·e : cet élément n'existe plus. ». */
export function withReason(outcome: string, reason: string): string {
  return `${outcome} : ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`
}
