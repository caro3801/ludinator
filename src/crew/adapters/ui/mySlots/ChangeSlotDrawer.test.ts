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
    expect(d.querySelector('.ds-list__title')!.textContent).toBe('samedi · Accueil 19:00–21:00')
    expect(d.querySelector('.ds-list__meta')!.textContent).toBe('il manque 2')
    d.querySelector('button')!.click()
    d.querySelector('button')!.click()
    expect(picks).toEqual(['s1'])
    expect(d.querySelector('button')!.disabled).toBe(true)
    release()
    await Promise.resolve()
    await Promise.resolve()
    expect(d.querySelector('button')!.disabled).toBe(false)
  })

  it('disables the buttons offline', () => {
    const d = mount()
    d.candidates = [slot]
    d.online = false
    expect(d.querySelector('button')!.disabled).toBe(true)
  })
})
