import { describe, it, expect, vi } from 'vitest'
import { sendErrorHandler } from './sendErrorHandler'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

describe('sendErrorHandler', () => {
  it('shows domain and connection errors', () => {
    const show = vi.fn()
    sendErrorHandler(show)(new Error('Activity not found: a1'))
    expect(show).toHaveBeenCalledWith('Activity not found: a1')
  })

  it('stays silent on forbidden: the shell already says « Action refusée »', () => {
    const show = vi.fn()
    sendErrorHandler(show)(new Error('forbidden'))
    expect(show).not.toHaveBeenCalled()
  })

  it('shows a non-Error rejection as text', () => {
    const show = vi.fn()
    sendErrorHandler(show)('boom')
    expect(show).toHaveBeenCalledWith('boom')
  })

  it('fest.ts routes every ws.send rejection through it (no raw « forbidden » alert)', () => {
    const source = readFileSync(join(__dirname, '../../fest.ts'), 'utf8')
    expect(source).not.toMatch(/\.catch\(\(err: Error\) => showError\(err\.message\)\)/)
    expect(source.match(/\.catch\(onSendError\)/g)).toHaveLength(2)
  })
})
