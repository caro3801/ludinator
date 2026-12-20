/** Hands a generated file (e.g. the attendance CSV) to the person, as a download. */
export interface FileDownloader {
  download(fileName: string, content: string, mimeType: string): void
}
