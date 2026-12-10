import { beforeEach, describe, expect, it } from 'vitest'
import './DsStatus'

function make(tone: string | null, text = '1 / 3'): HTMLElement {
  const s = document.createElement('ds-status')
  if (tone !== null) s.setAttribute('tone', tone)
  s.append(text)
  document.body.append(s)
  return s
}

describe('ds-status', () => {
  beforeEach(() => { document.body.innerHTML = '' })

  it.each([['warning'], ['success'], ['danger']])('renders an icon and the text for %s', tone => {
    const s = make(tone)
    expect(s.textContent).toBe('1 / 3')
    expect(s.querySelectorAll('ds-icon')).toHaveLength(1)
  })

  it.each([
    ['warning', 'warning'],
    ['success', 'check'],
    ['danger', 'close'],
  ])('uses the %s icon %s, decorative', (tone, icon) => {
    const i = make(tone).querySelector('ds-icon')
    expect(i?.getAttribute('name')).toBe(icon)
    expect(i?.hasAttribute('label')).toBe(false)
    expect(i?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('renders no icon for neutral, unknown or missing tone', () => {
    for (const tone of ['neutral', 'bogus', null]) {
      document.body.innerHTML = ''
      const s = make(tone)
      expect(s.querySelector('ds-icon')).toBeNull()
      expect(s.textContent).toBe('1 / 3')
    }
  })

  it('swaps the icon when the tone changes without duplicating or wiping text', () => {
    const s = make('warning')
    s.setAttribute('tone', 'success')
    expect(s.querySelectorAll('ds-icon')).toHaveLength(1)
    expect(s.querySelector('ds-icon')?.getAttribute('name')).toBe('check')
    s.setAttribute('tone', 'neutral')
    expect(s.querySelector('ds-icon')).toBeNull()
    expect(s.textContent).toBe('1 / 3')
  })

  it('does not duplicate the icon when reconnected', () => {
    const s = make('danger')
    document.body.append(s)
    expect(s.querySelectorAll('ds-icon')).toHaveLength(1)
  })
})
