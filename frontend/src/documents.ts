import { storageQuery } from './storage'

export interface StoredDocument {
  id: string
  name: string
  size: number
  addedAt: number
  pdf: Blob
}

export const MAX_PDF_BYTES = 20 * 1024 * 1024

export async function validatePdf(file: File) {
  if (!file.name.toLowerCase().endsWith('.pdf')) throw new Error('Choose a PDF file.')
  if (file.size > MAX_PDF_BYTES) throw new Error('Choose a PDF smaller than 20 MB.')
  const header = await file.slice(0, 5).text()
  if (header !== '%PDF-') throw new Error('This file does not have a valid PDF header.')
}

export async function listDocuments() {
  const items = await storageQuery<StoredDocument[]>('documents', 'readonly', (store) => store.getAll())
  return items.sort((a, b) => b.addedAt - a.addedAt)
}

export async function saveDocument(file: File) {
  await validatePdf(file)
  const item: StoredDocument = {
    id: crypto.randomUUID(),
    name: file.name,
    size: file.size,
    addedAt: Date.now(),
    pdf: file.slice(0, file.size, 'application/pdf'),
  }
  await storageQuery('documents', 'readwrite', (store) => store.add(item))
  return item
}

export function removeDocument(id: string) {
  return storageQuery('documents', 'readwrite', (store) => store.delete(id))
}

export function clearDocuments() {
  return storageQuery('documents', 'readwrite', (store) => store.clear())
}

export function formatSize(bytes: number) {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`
}
