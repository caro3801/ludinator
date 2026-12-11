export class SlotFullError extends Error {
  constructor() {
    super('slot-full')
    this.name = 'SlotFullError'
  }
}
