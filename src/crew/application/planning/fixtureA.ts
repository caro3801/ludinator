import type { CrewView } from './CrewView'

/**
 * "Fixture A": shared by the planning read-model tests and the Planning screen tests.
 * Test-only data (never imported by production code). Festival: vendredi 2026-07-03, samedi 07-04,
 * dimanche 07-05 (editionDays configured).
 *
 * Slots (min = posts' minVolunteers) and who is assigned:
 *   bar     (min 3)  bar-sam-16  samedi 16:00-18:00  nobody       0/3  todo   <- Paul's 16:00-18:00 case
 *                    bar-sam-18  samedi 18:00-20:00  Lea          1/3  todo   <- the picker slot
 *                    bar-dim-14  dimanche 14:00-16:00 nobody      0/3  todo
 *   montage (min 2)  montage-ven-am vendredi 10:00-12:00 Tom (2 h)    1/2 todo
 *                    montage-ven-pm vendredi 14:00-18:00 Ines (4 h)   1/2 todo
 *   accueil (min 1)  accueil-sam samedi 18:00-22:00 Max          1/1  complete (Max busy vs bar-sam-18)
 *   cuisine (min 1)  cuisine-ven vendredi 08:00-10:00 Karim (2 h), cuisine-sam samedi 09:30-14:00 Karim (4 h 30)
 *                    -> Karim = 6.5 h, both complete
 *   parking (min 2)  no slot at all
 * => todoCount (no filter) = 3 (bar) + 2 (montage) = 5; samedi only = 2; vendredi only = 2; dimanche only = 1.
 *
 * Presences: Lea vendredi absent / samedi all day / dimanche 10:00-18:00 -> 'Sam, Dim 10–18';
 * Paul samedi 14:00-17:00 only (unavailable for bar-sam-16 and bar-sam-18). Everyone else: all days.
 *
 * Picker for bar-sam-18: available = Tom (2 h), Ines (4 h), Karim (6.5 h); unavailable = Paul;
 * busy = Max ('occupé·e : Accueil 18:00–22:00'); Lea is already assigned (absent from every group).
 */
export const fixtureA: CrewView = {
  volunteers: [
    { id: 'lea', name: 'Léa' },
    { id: 'tom', name: 'Tom' },
    { id: 'ines', name: 'Inès' },
    { id: 'paul', name: 'Paul' },
    { id: 'max', name: 'Max' },
    { id: 'karim', name: 'Karim' },
  ],
  posts: [
    {
      id: 'bar', name: 'Bar', minVolunteers: 3, location: 'Grande salle',
      slots: [
        { id: 'bar-sam-16', postId: 'bar', window: { day: 'samedi', startTime: '16:00', endTime: '18:00' } },
        { id: 'bar-sam-18', postId: 'bar', window: { day: 'samedi', startTime: '18:00', endTime: '20:00' } },
        { id: 'bar-dim-14', postId: 'bar', window: { day: 'dimanche', startTime: '14:00', endTime: '16:00' } },
      ],
    },
    {
      id: 'montage', name: 'Montage', minVolunteers: 2, location: 'Hall',
      slots: [
        { id: 'montage-ven-am', postId: 'montage', window: { day: 'vendredi', startTime: '10:00', endTime: '12:00' } },
        { id: 'montage-ven-pm', postId: 'montage', window: { day: 'vendredi', startTime: '14:00', endTime: '18:00' } },
      ],
    },
    {
      id: 'accueil', name: 'Accueil', minVolunteers: 1, location: 'Entrée',
      slots: [
        { id: 'accueil-sam', postId: 'accueil', window: { day: 'samedi', startTime: '18:00', endTime: '22:00' } },
      ],
    },
    {
      id: 'cuisine', name: 'Cuisine', minVolunteers: 1, location: '',
      slots: [
        { id: 'cuisine-ven', postId: 'cuisine', window: { day: 'vendredi', startTime: '08:00', endTime: '10:00' } },
        { id: 'cuisine-sam', postId: 'cuisine', window: { day: 'samedi', startTime: '09:30', endTime: '14:00' } },
      ],
    },
    { id: 'parking', name: 'Parking', minVolunteers: 2, location: 'Extérieur', slots: [] },
  ],
  schedule: {
    id: 'schedule-1',
    editionId: 'edition-1',
    assignments: [
      { id: 'a1', volunteerId: 'lea', slotId: 'bar-sam-18' },
      { id: 'a2', volunteerId: 'tom', slotId: 'montage-ven-am' },
      { id: 'a3', volunteerId: 'ines', slotId: 'montage-ven-pm' },
      { id: 'a4', volunteerId: 'max', slotId: 'accueil-sam' },
      { id: 'a5', volunteerId: 'karim', slotId: 'cuisine-ven' },
      { id: 'a6', volunteerId: 'karim', slotId: 'cuisine-sam' },
    ],
  },
  accountLinks: [],
  presences: {
    lea: { vendredi: { kind: 'absent' }, samedi: { kind: 'allDay' }, dimanche: { kind: 'range', from: '10:00', to: '18:00' } },
    paul: { samedi: { kind: 'range', from: '14:00', to: '17:00' } },
  },
  editionDays: ['2026-07-03', '2026-07-04', '2026-07-05'],
}
