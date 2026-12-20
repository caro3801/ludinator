export class VolunteerAlreadyExistsError extends Error {
  constructor(name: string) {
    super(`Un bénévole avec le nom "${name}" existe déjà.`)
    this.name = 'VolunteerAlreadyExistsError'
  }
}
