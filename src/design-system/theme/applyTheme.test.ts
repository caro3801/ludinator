import { describe, it, expect, beforeEach } from 'vitest'
import { applyTheme } from './applyTheme'

describe('applyTheme', () => {
  let html: HTMLElement

  beforeEach(() => {
    html = document.createElement('html')
  })

  it('sets data-theme to contrast', () => {
    applyTheme(html, 'contrast')
    expect(html.dataset.theme).toBe('contrast')
  })

  it('sets data-theme to normal', () => {
    applyTheme(html, 'normal')
    expect(html.dataset.theme).toBe('normal')
  })

  it('removes data-theme for auto', () => {
    html.dataset.theme = 'contrast'
    applyTheme(html, 'auto')
    expect(html.hasAttribute('data-theme')).toBe(false)
  })
})
