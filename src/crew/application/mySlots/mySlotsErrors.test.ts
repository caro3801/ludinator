import { describe, it, expect } from 'vitest'
import { mySlotsErrorMessage } from './mySlotsErrors'
import { ConflictError } from '../../domain/errors/ConflictError'

describe('mySlotsErrorMessage', () => {
  const window = { day: 'samedi', startTime: '18:00', endTime: '20:00' }
  it.each([
    [new Error('slot-full'), 'Ce créneau est maintenant complet.'],
    [new ConflictError('lea', window), 'Tu as déjà un créneau à ce moment-là.'],
    [new Error('forbidden'), "Ton compte n'est pas encore relié à un bénévole."],
    [new Error('offline'), 'Hors ligne : reconnecte-toi pour modifier tes créneaux.'],
    [new Error('connection-lost'), 'Connexion perdue : vérifie tes créneaux une fois reconnecté·e.'],
    [new Error('boom'), "Le changement n'a pas pu être enregistré."],
    ['weird', "Le changement n'a pas pu être enregistré."],
  ])('%s', (err, text) => expect(mySlotsErrorMessage(err)).toBe(text))
})
