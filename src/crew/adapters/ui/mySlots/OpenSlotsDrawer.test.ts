import { afterEach, describe, expect, it } from 'vitest'
import { OpenSlotsDrawer } from './OpenSlotsDrawer'
import './OpenSlotsDrawer'

const slot = (slotId: string, day: string) => ({ slotId, postName: 'Accueil', location: 'Hall', day, startTime: '19:00', endTime: '21:00', missing: 1 })

function mount(): OpenSlotsDrawer {
  const drawer = document.createElement('open-slots-drawer') as OpenSlotsDrawer
  document.body.append(drawer)
  return drawer
}

afterEach(() => document.body.replaceChildren())

describe('OpenSlotsDrawer', () => {
  it('says when everything is full', () => {
    const d = mount()
    d.slots = []
    expect(d.textContent).toBe('Tous les créneaux sont complets.')
  })

  it('groups by day and takes a slot', () => {
    const d = mount()
    const taken: string[] = []
    d.onTake = id => { taken.push(id) }
    d.slots = [slot('a', 'samedi'), slot('b', 'dimanche')]
    expect([...d.querySelectorAll('h3')].map(h => h.textContent)).toEqual(['Samedi', 'Dimanche'])
    d.querySelector<HTMLButtonElement>('button[aria-label="Je prends Accueil dimanche 19:00–21:00"]')!.click()
    expect(taken).toEqual(['b'])
  })
})
