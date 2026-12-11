import { afterEach, describe, expect, it, vi } from 'vitest'

describe('shell entry point', () => {
  afterEach(() => {
    localStorage.removeItem('ludinator:theme')
    document.documentElement.removeAttribute('data-theme')
    vi.resetModules()
  })

  it('applies the stored theme preference and defines <app-shell>', async () => {
    localStorage.setItem('ludinator:theme', 'contrast')
    vi.resetModules()
    await import('./shell')
    expect(document.documentElement.dataset.theme).toBe('contrast')
    expect(customElements.get('app-shell')).toBeDefined()
  })
})
