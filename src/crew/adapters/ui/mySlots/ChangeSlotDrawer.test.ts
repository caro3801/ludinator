import { afterEach, describe, expect, it } from 'vitest'
import { ChangeSlotDrawer } from './ChangeSlotDrawer'
import './ChangeSlotDrawer'

const slot = { slotId: 's1', postName: 'Accueil', location: '', day: 'samedi', startTime: '19:00', endTime: '21:00', missing: 2 }

function mount(): ChangeSlotDrawer {
  const drawer = document.createElement('change-slot-drawer') as ChangeSlotDrawer
  document.body.append(drawer)
  return drawer
}

afterEach(() => document.body.replaceChildren())

describe('ChangeSlotDrawer', () => {
  it('shows the empty message', () => {
    const d = mount()
    d.candidates = []
    expect(d.textContent).toBe("Aucun créneau à pourvoir sans chevauchement pour l'instant")
  })

  it('renders a row per candidate and picks once while pending', async () => {
    const d = mount()
    const picks: string[] = []
    let release: () => void = () => {}
    d.onPick = id => { picks.push(id); return new Promise<void>(r => { release = r }) }
    d.candidates = [slot]
    expect([...d.querySelectorAll('.ds-list__title.ds-parts > *')].map(p => p.textContent)).toEqual(['Samedi', 'Accueil', '19:00–21:00'])
    // Beside the long button, a phone would cut the day and the hours: the button goes below.
    expect(d.querySelector('.ds-list__item')!.classList.contains('ds-list__item--line')).toBe(true)
    expect(d.querySelector('.ds-list__meta')!.textContent).toBe('il manque 2')
    d.querySelector('button')!.click()
    d.querySelector('button')!.click()
    expect(picks).toEqual(['s1'])
    expect(d.querySelector('button')!.getAttribute('aria-disabled')).toBe('true')
    release()
    await Promise.resolve()
    await Promise.resolve()
    expect(d.querySelector('button')!.hasAttribute('aria-disabled')).toBe(false)
  })

  it('marks the buttons unavailable offline (still focusable) and ignores their clicks', () => {
    const d = mount()
    const picks: string[] = []
    d.onPick = id => { picks.push(id) }
    d.candidates = [slot]
    d.online = false
    const button = d.querySelector('button')!
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.disabled).toBe(false)
    button.click()
    expect(picks).toEqual([])
  })

  it('keeps focus on the picked button while pending and across re-renders', () => {
    const d = mount()
    d.onPick = () => new Promise<void>(() => {})
    d.candidates = [slot, { ...slot, slotId: 's2', startTime: '22:00', endTime: '23:00' }]
    const second = () => d.querySelector<HTMLButtonElement>('button[data-key="move:s2"]')!
    second().focus()
    d.candidates = [slot, { ...slot, slotId: 's2', startTime: '22:00', endTime: '23:00' }]
    expect(document.activeElement).toBe(second())
    second().click()
    expect(document.activeElement).toBe(second())
  })

  it('falls back to the first button, then to the empty message, when the focused one is gone', () => {
    const d = mount()
    d.candidates = [slot, { ...slot, slotId: 's2' }]
    d.querySelector<HTMLButtonElement>('button[data-key="move:s2"]')!.focus()
    d.candidates = [slot]
    expect(document.activeElement).toBe(d.querySelector('button[data-key="move:s1"]'))
    d.candidates = []
    expect(document.activeElement).toBe(d.querySelector('p'))
  })
})
