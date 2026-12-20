import type { FileDownloader } from '../../ports/FileDownloader'

type ObjectUrls = Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'>

/**
 * Browser download: a Blob of the content behind a temporary `download` link, clicked then removed.
 * The object URL is freed on the next task, once the browser has started the download.
 */
export class BrowserFileDownloader implements FileDownloader {
  constructor(private readonly urls: ObjectUrls = URL) {}

  download(fileName: string, content: string, mimeType: string): void {
    const url = this.urls.createObjectURL(new Blob([content], { type: mimeType }))
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.hidden = true
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => this.urls.revokeObjectURL(url), 0)
  }
}
