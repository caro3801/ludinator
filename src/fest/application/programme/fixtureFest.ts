import type { FestView, RegistrationView, SlotView } from './FestView'

/**
 * Test-only shared fixture. Edition days: 2026-07-04 (samedi), 2026-07-05 (dimanche).
 *
 * | slot            | window        | min/max | registered | waitlist | fill                    |
 * |-----------------|---------------|---------|------------|----------|-------------------------|
 * | Tournoi samedi  | 15:00-17:00   | -/2     | Léa, Tom   | Inès, Noé| Complet · 2 en attente  |
 * | Atelier crêpes  | 10:00-11:00   | -/-     | Sam (10:05)| -        | 1 inscrit·e             |
 * | Quiz dimanche   | 14:00-15:00   | 4/10    | 1          | -        | 1 / 10, il manque 3     |
 * | Tournoi dimanche| 15:00-17:00   | -/-     | -          | -        | 0 inscrit·e             |
 */
export const fixtureEditionDays = ['2026-07-04', '2026-07-05']

const reg = (id: string, personName: string | null, extra: Partial<RegistrationView> = {}): RegistrationView =>
  ({ id, personName, waitlisted: false, rank: null, promotedAt: null, ...extra })

const slot = (id: string, activityId: string, day: string, startTime: string, endTime: string,
  min: number | null, max: number | null, registrations: RegistrationView[]): SlotView => {
  const waitlistCount = registrations.filter(r => r.waitlisted).length
  return { id, activityId, day, startTime, endTime, min, max, registeredCount: registrations.length - waitlistCount, waitlistCount, registrations }
}

export const fixtureFest: FestView = {
  entryLog: null,
  activities: [
    {
      id: 'tournoi', name: 'Tournoi', location: 'Grande tente',
      slots: [
        slot('tournoi-dim-15', 'tournoi', 'dimanche', '15:00', '17:00', null, null, []),
        slot('tournoi-sam-15', 'tournoi', 'samedi', '15:00', '17:00', null, 2, [
          reg('r-lea', 'Léa'), reg('r-tom', 'Tom'),
          reg('r-ines', 'Inès', { waitlisted: true, rank: 1 }),
          reg('r-noe', 'Noé', { waitlisted: true, rank: 2 }),
        ]),
      ],
    },
    {
      id: 'crepes', name: 'Atelier crêpes', location: '',
      slots: [
        slot('crepes-sam-10', 'crepes', 'samedi', '10:00', '11:00', null, null, [
          reg('r-sam', 'Sam', { promotedAt: new Date(2026, 6, 4, 10, 5).toISOString() }),
        ]),
      ],
    },
    {
      id: 'quiz', name: 'Quiz', location: null,
      slots: [slot('quiz-dim-14', 'quiz', 'dimanche', '14:00', '15:00', 4, 10, [reg('r-zoe', 'Zoé')])],
    },
  ],
}
