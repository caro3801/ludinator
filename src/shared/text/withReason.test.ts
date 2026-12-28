import { describe, expect, it } from 'vitest'
import { withReason } from './withReason'

describe('withReason', () => {
  it('makes one sentence of an outcome and its reason', () => {
    expect(withReason('Léa non inscrit·e', "Cet élément n'existe plus.")).toBe("Léa non inscrit·e : cet élément n'existe plus.")
  })
})
