import { describe, it, expect } from 'vitest'
import { escapeHtml } from './escapeHtml'

describe('escapeHtml', () => {
  it('escapes the five HTML-significant characters', () => {
    expect(escapeHtml(`<img src=x onerror="a('b')">&`)).toBe('&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;')
  })

  it('leaves plain text untouched', () => {
    expect(escapeHtml('Léa Martin – 10:00')).toBe('Léa Martin – 10:00')
  })

  it('stringifies numbers, null and undefined safely', () => {
    expect(escapeHtml(42)).toBe('42')
    expect(escapeHtml(null)).toBe('')
    expect(escapeHtml(undefined)).toBe('')
  })

  it('leaves no raw markup or quote in a hostile payload (DOM round-trips are covered by each UI component test)', () => {
    expect(escapeHtml(`"><img src=x onerror=alert(1)>'`)).not.toMatch(/[<>"']/)
  })
})
