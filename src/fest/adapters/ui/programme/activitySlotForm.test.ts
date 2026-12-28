import { describe, expect, it, vi } from 'vitest'
import { activitySlotForm, validateActivitySlotDraft, type ActivitySlotDraft } from './activitySlotForm'

const draft = (over: Partial<ActivitySlotDraft> = {}): ActivitySlotDraft =>
  ({ day: 'samedi', startTime: '15:00', endTime: '17:00', max: '', min: '', ...over })

describe('validateActivitySlotDraft', () => {
  it('accepts a slot with no limits', () => {
    expect(validateActivitySlotDraft(draft())).toEqual({})
  })

  it('reuses the day and hour checks', () => {
    expect(validateActivitySlotDraft(draft({ day: '', startTime: '17:00', endTime: '15:00' }))).toEqual({
      day: 'Indique le jour.',
      endTime: "L'heure de fin doit suivre l'heure de début.",
    })
  })

  it('wants whole numbers of at least 1 for the limits', () => {
    expect(validateActivitySlotDraft(draft({ max: '0', min: '1.5' }))).toEqual({
      max: "Le maximum doit être un nombre entier d'au moins 1.",
      min: "Le minimum doit être un nombre entier d'au moins 1.",
    })
  })

  it('puts « minimum above maximum » under Minimum', () => {
    expect(validateActivitySlotDraft(draft({ min: '5', max: '3' }))).toEqual({
      min: 'Le minimum doit être inférieur ou égal au maximum.',
    })
  })
})

describe('activitySlotForm', () => {
  it('stacks its content with the design-system gap', () => {
    const { root } = activitySlotForm({
      days: [{ name: 'samedi', date: '2026-07-04' }],
      draft: draft(),
      errors: {},
      submitLabel: 'Ajouter',
      onSubmit: () => {},
      onCancel: () => {},
    })
    expect(root.classList.contains('ds-stack')).toBe(true)
    const cancel = [...root.querySelectorAll('button')].find(b => b.textContent === 'Annuler')!
    expect(cancel.parentElement!.classList.contains('ds-actions')).toBe(true)
  })

  const days = [{ name: 'samedi', date: '2026-07-04' }, { name: 'dimanche', date: '2026-07-05' }]

  it('has the five labelled fields and keeps the draft up to date', () => {
    const d = draft()
    const form = activitySlotForm({ days, draft: d, errors: {}, submitLabel: 'Ajouter', onSubmit: vi.fn(), onCancel: vi.fn() })
    document.body.append(form.root)
    const labels = [...form.root.querySelectorAll('label')].map(l => l.textContent)
    expect(labels).toEqual(['Jour', 'Début', 'Fin', 'Maximum (facultatif)', 'Minimum (facultatif)'])
    const max = form.root.querySelector<HTMLInputElement>('[data-key="slot-field:max"]')!
    max.value = '12'
    max.dispatchEvent(new Event('input'))
    expect(d.max).toBe('12')
    form.root.remove()
  })

  it('shows the warning above the save button', () => {
    const form = activitySlotForm({ days, draft: draft(), errors: {}, submitLabel: 'Enregistrer', warning: '3 inscrit·es ne seront pas prévenu·es.', onSubmit: vi.fn(), onCancel: vi.fn() })
    const notice = form.root.querySelector('.ds-notice--warning')!
    expect(notice.textContent).toContain('3 inscrit·es ne seront pas prévenu·es.')
    const save = form.root.querySelector('[data-key="slot-save"]')!
    expect(notice.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
