import { describe, expect, it } from 'vitest'
import { festRefusalMessage } from './festRefusals'

describe('festRefusalMessage: entries', () => {
  const msg = (m: string) => festRefusalMessage(new Error(m))

  it('explains an entry from before the last reset', () => {
    expect(msg('Entry recorded before the last reset')).toBe("Saisie d'avant la réinitialisation, ignorée.")
  })

  it('stays silent on an entry already recorded', () => {
    expect(msg('Entry already exists')).toBeNull()
  })

  it('says a vanished entry no longer exists, before the generic not-found rule', () => {
    expect(msg('Entry not found')).toBe("Cette saisie n'existe plus.")
    expect(msg('Activity not found: x')).toBe("Cet élément n'existe plus.")
  })

  it('asks for at least one person', () => {
    expect(msg('An entry counts at least one person')).toBe('Ajoute au moins une personne.')
  })
})
