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

const alice = 'uid-alice'
const bob = 'uid-bob'

beforeEach(async () => {
  await clearDocuments(alice)
  await clearDocuments(bob)
})

describe('browser document storage', () => {
  it('persists PDF bytes and metadata across database connections', async () => {
    const contents = '%PDF-1.7\nphase-1 test payload'
    const file = new File([contents], 'WORKSPACE.PDF', { type: 'application/octet-stream' })
    const entry = await saveDocument(file, alice)
    const [stored] = await listDocuments(alice)
    expect(stored.id).toBe(entry.id)
    expect(stored.ownerUid).toBe(alice)
    expect(stored.name).toBe(file.name)
    expect(stored.size).toBe(file.size)
    expect(stored.pdf.type).toBe('application/pdf')
    expect(await stored.pdf.text()).toBe(contents)

    await removeDocument(stored.id, alice)
    expect(await listDocuments(alice)).toEqual([])
  })

  it('rejects wrong names, invalid headers, and oversized files', async () => {
    await expect(validatePdf(new File(['%PDF-1.7'], 'brief.txt'))).rejects.toThrow('Choose a PDF file.')
    await expect(saveDocument(new File(['not a PDF'], 'brief.pdf'), alice)).rejects.toThrow(
      'valid PDF header',
    )
    const oversized = new File(['%PDF-', new Uint8Array(MAX_PDF_BYTES)], 'large.pdf')
    await expect(validatePdf(oversized)).rejects.toThrow('20 MB')
    expect(await listDocuments(alice)).toEqual([])
  })

  it('keeps each account’s library isolated', async () => {
    const mine = await saveDocument(new File(['%PDF-1.7 a'], 'alice.pdf'), alice)
    await saveDocument(new File(['%PDF-1.7 b'], 'bob.pdf'), bob)
    expect((await listDocuments(alice)).map((item) => item.name)).toEqual(['alice.pdf'])
    expect((await listDocuments(bob)).map((item) => item.name)).toEqual(['bob.pdf'])

    await expect(removeDocument(mine.id, bob)).rejects.toThrow('does not belong')
    expect(await listDocuments(alice)).toHaveLength(1)

    await clearDocuments(bob)
    expect(await listDocuments(bob)).toEqual([])
    expect(await listDocuments(alice)).toHaveLength(1)
  })
})
