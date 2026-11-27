import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

export interface PdfText {
  pages: { number: number; text: string }[]
  skippedPages: number
  truncated: boolean
}

const MAX_PAGES = 300
const MAX_CHARACTERS = 500_000

export async function readPdfText(file: Blob): Promise<PdfText> {
  const task = getDocument({ data: await file.arrayBuffer(), stopAtErrors: true })
  try {
    const pdf = await task.promise
    const pages: PdfText['pages'] = []
    let remaining = MAX_CHARACTERS
    let truncated = false
    for (let number = 1; number <= Math.min(pdf.numPages, MAX_PAGES) && remaining > 0; number++) {
      const page = await pdf.getPage(number)
      const content = await page.getTextContent()
      const text = content.items
        .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : ''))
        .join('')
        .trim()
      if (text.length > remaining) truncated = true
      pages.push({ number, text: text.slice(0, remaining) })
      remaining -= text.length
      page.cleanup()
    }
    return { pages, skippedPages: pdf.numPages - pages.length, truncated }
  } finally {
    await task.destroy()
  }
}
