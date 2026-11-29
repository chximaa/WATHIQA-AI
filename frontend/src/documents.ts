import { deleteOwned, storageQuery } from './storage'

export interface StoredDocument {
  id: string
  ownerUid: string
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

export async function listDocuments(uid: string) {
  const items = await storageQuery<StoredDocument[]>('documents', 'readonly', (store) =>
    store.index('ownerUid').getAll(uid),
  )
  return items.sort((a, b) => b.addedAt - a.addedAt)
}

export async function saveDocument(file: File, uid: string) {
  await validatePdf(file)
  const item: StoredDocument = {
    id: crypto.randomUUID(),
    ownerUid: uid,
    name: file.name,
    size: file.size,
    addedAt: Date.now(),
    pdf: file.slice(0, file.size, 'application/pdf'),
  }
  await storageQuery('documents', 'readwrite', (store) => store.add(item))
  return item
}

export async function removeDocument(id: string, uid: string) {
  const item = await storageQuery<StoredDocument | undefined>('documents', 'readonly', (store) =>
    store.get(id),
  )
  if (!item || item.ownerUid !== uid) throw new Error('This document does not belong to your account.')
  await storageQuery('documents', 'readwrite', (store) => store.delete(id))
}

export function clearDocuments(uid: string) {
  return deleteOwned('documents', uid)
}

export function formatSize(bytes: number) {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`
}
