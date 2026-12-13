import type { CrewView } from '../planning/CrewView'

/**
 * Fixture shared by the "Mes créneaux" tests (read model and screen). Test-only data.
 * Festival: samedi 2026-07-04, dimanche 2026-07-05. Léa (account 'u-lea') is on:
 *   accueil-sam  samedi 14:00-16:00 (min 1, location '')       alone
 *   bar-sam      samedi 18:00-20:00 (min 3, 'Grande tente')    with Tom and Inès
 *   bar-dim      dimanche 12:00-14:00 (min 3)                  alone
 */
export const fixtureMySlots: CrewView = {
  volunteers: [
    { id: 'lea', name: 'Léa' },
    { id: 'tom', name: 'Tom' },
    { id: 'ines', name: 'Inès' },
  ],
  posts: [
    {
      id: 'accueil', name: 'Accueil', minVolunteers: 1, location: '',
      slots: [{ id: 'accueil-sam', postId: 'accueil', window: { day: 'samedi', startTime: '14:00', endTime: '16:00' } }],
    },
    {
      id: 'bar', name: 'Bar', minVolunteers: 3, location: 'Grande tente',
      slots: [
        { id: 'bar-sam', postId: 'bar', window: { day: 'samedi', startTime: '18:00', endTime: '20:00' } },
        { id: 'bar-dim', postId: 'bar', window: { day: 'dimanche', startTime: '12:00', endTime: '14:00' } },
      ],
    },
  ],
  schedule: {
    id: 'schedule-1',
    editionId: 'edition-1',
    assignments: [
      { id: 'a1', volunteerId: 'lea', slotId: 'accueil-sam' },
      { id: 'a2', volunteerId: 'lea', slotId: 'bar-sam' },
      { id: 'a3', volunteerId: 'tom', slotId: 'bar-sam' },
      { id: 'a4', volunteerId: 'ines', slotId: 'bar-sam' },
      { id: 'a5', volunteerId: 'lea', slotId: 'bar-dim' },
    ],
  },
  accountLinks: [{ accountId: 'u-lea', volunteerId: 'lea' }],
  presences: {},
  editionDays: ['2026-07-04', '2026-07-05'],
}
