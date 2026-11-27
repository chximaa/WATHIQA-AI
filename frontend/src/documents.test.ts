import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearDocuments,
  listDocuments,
  MAX_PDF_BYTES,
  removeDocument,
  saveDocument,
  validatePdf,
} from './documents'

beforeEach(async () => {
  await clearDocuments()
})

describe('browser document storage', () => {
  it('persists PDF bytes and metadata across database connections', async () => {
    const contents = '%PDF-1.7\nphase-1 test payload'
    const file = new File([contents], 'WORKSPACE.PDF', { type: 'application/octet-stream' })
    const entry = await saveDocument(file)
    const [stored] = await listDocuments()
    expect(stored.id).toBe(entry.id)
    expect(stored.name).toBe(file.name)
    expect(stored.size).toBe(file.size)
    expect(stored.pdf.type).toBe('application/pdf')
    expect(await stored.pdf.text()).toBe(contents)

    await removeDocument(stored.id)
    expect(await listDocuments()).toEqual([])
  })

  it('rejects wrong names, invalid headers, and oversized files', async () => {
    await expect(validatePdf(new File(['%PDF-1.7'], 'brief.txt'))).rejects.toThrow('Choose a PDF file.')
    await expect(saveDocument(new File(['not a PDF'], 'brief.pdf'))).rejects.toThrow('valid PDF header')
    const oversized = new File(['%PDF-', new Uint8Array(MAX_PDF_BYTES)], 'large.pdf')
    await expect(validatePdf(oversized)).rejects.toThrow('20 MB')
    expect(await listDocuments()).toEqual([])
  })
})
