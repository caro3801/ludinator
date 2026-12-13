/** The three panes of the Fest screen. */
export type FestSection = 'programme' | 'entries' | 'attendance'

const SECTIONS: readonly FestSection[] = ['programme', 'entries', 'attendance']

/** Anything unknown (nothing saved, an old or foreign value) opens on the programme. */
export function parseFestSection(value: unknown): FestSection {
  return SECTIONS.find(section => section === value) ?? 'programme'
}
