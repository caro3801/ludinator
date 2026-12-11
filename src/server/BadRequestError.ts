/**
 * A command whose payload does not have the expected shape.
 * Its message is the wire error code: the dispatcher answers `{ id, ok: false, error: 'bad-request' }`.
 */
export class BadRequestError extends Error {
  constructor() {
    super('bad-request')
    this.name = 'BadRequestError'
  }
}
