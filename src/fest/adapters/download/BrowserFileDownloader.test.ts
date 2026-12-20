import { afterEach, describe, expect, it, vi } from 'vitest'
import { BrowserFileDownloader } from './BrowserFileDownloader'

/** The Blob's raw bytes (a text read would strip the BOM). */
const readBytes = (blob: Blob): Promise<number[]> => new Promise(resolve => {
  const reader = new FileReader()
  reader.onload = () => resolve([...new Uint8Array(reader.result as ArrayBuffer)])
  reader.readAsArrayBuffer(blob)
})

afterEach(() => {
  vi.useRealTimers()
  document.body.replaceChildren()
})

describe('BrowserFileDownloader', () => {
  it('clicks a temporary download link to a Blob of the content, then removes it and frees the URL', async () => {
    vi.useFakeTimers()
    const urls = { createObjectURL: vi.fn((_: Blob) => 'blob:fake'), revokeObjectURL: vi.fn() }
    const clicked: Array<{ href: string; download: string; connected: boolean }> = []
    document.addEventListener('click', e => {
      const a = e.target as HTMLAnchorElement
      clicked.push({ href: a.getAttribute('href') ?? '', download: a.download, connected: a.isConnected })
      e.preventDefault() // jsdom does not navigate
    }, { once: true })

    new BrowserFileDownloader(urls).download('frequentation-edition-2026.csv', '\uFEFFdate;heure\r\n', 'text/csv;charset=utf-8')

    expect(clicked).toEqual([{ href: 'blob:fake', download: 'frequentation-edition-2026.csv', connected: true }])
    expect(document.body.querySelector('a')).toBeNull()
    const blob = urls.createObjectURL.mock.calls[0][0]
    expect(blob.type).toBe('text/csv;charset=utf-8')
    expect(urls.revokeObjectURL).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(urls.revokeObjectURL).toHaveBeenCalledWith('blob:fake')
    vi.useRealTimers()
    // UTF-8 with its BOM (EF BB BF), so a spreadsheet reads « é » right.
    expect(await readBytes(blob)).toEqual([0xEF, 0xBB, 0xBF, ...new TextEncoder().encode('date;heure\r\n')])
  })
})
