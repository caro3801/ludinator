import type { FestSection } from '../domain/festSection'

/** Remembers, per device, the pane the Fest screen was last left on. */
export interface FestViewStore {
  load(): FestSection
  save(section: FestSection): void
}
