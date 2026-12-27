import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import './PresenceEditor'
import type { PresenceEditor } from './PresenceEditor'
import type { Presence } from '../../../domain/model/Presence'

const DAYS = [
  { name: 'samedi', date: '2026-07-04' },
  { name: 'dimanche', date: '2026-07-05' },
]

function mount(presences: Record<string, Presence> = {}, days = DAYS) {
  const editor = document.createElement('presence-editor') as PresenceEditor
  const onChange = vi.fn()
  editor.onChange = onChange
  editor.days = days
  editor.presences = presences
  const main = document.createElement('main')
  main.append(editor)
  document.body.append(main)
  return { editor, onChange }
}

const seg = (root: ParentNode, label: string) =>
  [...root.querySelectorAll('ds-segmented')].find(s => s.getAttribute('label') === label)!

const choose = (root: ParentNode, day: string, value: string) =>
  [...seg(root, day).querySelectorAll('button')].find(b => b.value === value)!.click()

/** The row of a day, named by its visible title. */
const group = (root: ParentNode, day: string) => [...root.querySelectorAll('[role="group"]')]
  .find(g => root.querySelector(`#${g.getAttribute('aria-labelledby')}`)?.textContent?.toLowerCase() === day)!

function time(root: ParentNode, day: string, label: 'De' | 'À'): HTMLInputElement {
  const row = group(root, day)
  const lab = [...row.querySelectorAll('label')].find(l => l.textContent === label)!
  return row.querySelector<HTMLInputElement>(`#${lab.htmlFor}`)!
}

function setTime(input: HTMLInputElement, value: string) {
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

afterEach(() => document.body.replaceChildren())

describe('PresenceEditor', () => {
  it('stacks its content with the design-system gap', () => {
    const { editor } = mount({ samedi: { kind: 'range', from: '10:00', to: '12:00' } })
    expect(editor.classList.contains('ds-stack')).toBe(true)
    const row = group(editor, 'samedi')
    expect(row.classList.contains('ds-stack')).toBe(true)
    expect(row.querySelector('input[type="time"]')!.closest('.ds-field')!.parentElement!.classList.contains('ds-stack')).toBe(true)
  })

  it('shows which day each row is for, above its choice, ids unique in the page', () => {
    const { editor } = mount()
    const other = mount()
    const rows = [...editor.querySelectorAll('[role="group"]')]
    expect(rows.map(g => [g.firstElementChild!.textContent, g.children[1]!.localName])).toEqual([
      ['Samedi', 'ds-segmented'], ['Dimanche', 'ds-segmented'],
    ])
    expect(rows.map(g => g.getAttribute('aria-labelledby'))).toEqual(rows.map(g => g.firstElementChild!.id))
    const ids = [editor, other.editor].flatMap(e => [...e.querySelectorAll('[id]')].map(n => n.id))
    expect(new Set(ids).size).toBe(4)
  })

  it('has one segmented per day, labelled by the capitalized day, with the three choices', () => {
    const { editor } = mount()
    const segs = [...editor.querySelectorAll('ds-segmented')]
    expect(segs.map(s => s.getAttribute('label'))).toEqual(['Samedi', 'Dimanche'])
    expect([...segs[0]!.querySelectorAll('button')].map(b => [b.value, b.textContent])).toEqual([
      ['absent', 'Absent'], ['allDay', 'Toute la journée'], ['range', 'De… à…'],
    ])
    expect(segs.map(s => s.getAttribute('value'))).toEqual(['allDay', 'allDay'])
  })

  it('reflects the given presences and prefills the range', () => {
    const { editor } = mount({ samedi: { kind: 'absent' }, dimanche: { kind: 'range', from: '10:00', to: '18:00' } })
    expect(seg(editor, 'Samedi').getAttribute('value')).toBe('absent')
    expect(seg(editor, 'Dimanche').getAttribute('value')).toBe('range')
    expect(time(editor, 'dimanche', 'De').value).toBe('10:00')
    expect(time(editor, 'dimanche', 'À').value).toBe('18:00')
  })

  it('sends absent and allDay immediately', () => {
    const { editor, onChange } = mount()
    choose(editor, 'Samedi', 'absent')
    expect(onChange).toHaveBeenLastCalledWith('samedi', { kind: 'absent' })
    choose(editor, 'Samedi', 'allDay')
    expect(onChange).toHaveBeenLastCalledWith('samedi', { kind: 'allDay' })
  })

  it('shows empty time fields on range and sends once both are filled and valid', () => {
    const { editor, onChange } = mount()
    expect(editor.querySelector('input[type="time"]')).toBeNull()
    choose(editor, 'Dimanche', 'range')
    expect(onChange).not.toHaveBeenCalled()
    setTime(time(editor, 'dimanche', 'De'), '10:00')
    expect(onChange).not.toHaveBeenCalled()
    setTime(time(editor, 'dimanche', 'À'), '18:00')
    expect(onChange).toHaveBeenCalledWith('dimanche', { kind: 'range', from: '10:00', to: '18:00' })
  })

  it('shows the error and sends nothing when the end does not follow the start', () => {
    const { editor, onChange } = mount()
    choose(editor, 'Dimanche', 'range')
    setTime(time(editor, 'dimanche', 'De'), '18:00')
    setTime(time(editor, 'dimanche', 'À'), '10:00')
    expect(onChange).not.toHaveBeenCalled()
    expect(editor.textContent).toContain("L'heure de fin doit suivre l'heure de début.")
    setTime(time(editor, 'dimanche', 'À'), '20:00')
    expect(editor.textContent).not.toContain("L'heure de fin doit suivre")
    expect(onChange).toHaveBeenCalledWith('dimanche', { kind: 'range', from: '18:00', to: '20:00' })
  })

  it('keeps the range fields open across a new presences value until the range is saved', () => {
    const { editor } = mount()
    choose(editor, 'Dimanche', 'range')
    setTime(time(editor, 'dimanche', 'De'), '10:00')
    editor.presences = {}
    expect(time(editor, 'dimanche', 'De').value).toBe('10:00')
  })

  it('has no days message handled by the parent: renders nothing for no day', () => {
    const { editor } = mount({}, [])
    expect(editor.querySelectorAll('ds-segmented')).toHaveLength(0)
  })

  describe('a11y', () => {
    beforeAll(() => { axe.configure({ rules: [{ id: 'color-contrast', enabled: false }] }) })

    it('has no axe violation, no style attribute, no Bootstrap class', async () => {
      const { editor } = mount({ dimanche: { kind: 'range', from: '10:00', to: '18:00' } })
      const res = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })
      expect(res.violations).toEqual([])
      expect(editor.querySelectorAll('[style]')).toHaveLength(0)
      for (const cls of ['btn', 'form-control', 'form-select']) expect(editor.querySelector(`.${cls}`)).toBeNull()
    })
  })
})
