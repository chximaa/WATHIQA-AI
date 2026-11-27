import type { StoredDocument } from './documents'

export interface Fact {
  kind: string
  value: string
  page: number | null
}

export interface DocumentMetadata {
  name: string
  pages: number
  words: number
  characters: number
  empty_pages: number[]
  ocr_required: boolean
  properties: Record<string, string>
}

export interface TextReport {
  text: string
  facts: Fact[]
  duplicate_paragraphs: number
  language: string | null
}

export interface Report {
  metadata: DocumentMetadata
  pages: { number: number; text: string; ocr_required: boolean }[]
  analysis: TextReport
}

export interface Comparison {
  similarity: number
  added: number
  removed: number
  modified: number
  changes: { kind: 'added' | 'removed' | 'modified'; before: string[]; after: string[] }[]
  added_facts: Fact[]
  removed_facts: Fact[]
  truncated: boolean
  incomplete: boolean
  pages: { page: number; similarity: number | null }[]
}

export const apiOrigin = (import.meta.env.VITE_API_ORIGIN ?? '').replace(/\/$/, '')

interface DocumentResponses {
  extract: Report
  metadata: DocumentMetadata
  compare: Comparison
}

export interface Overview {
  extracted: number
  compared: number
  pages_processed: number
}

async function requestApi<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${apiOrigin}/api/${path}`, {
      ...init,
      signal: AbortSignal.timeout(60_000),
      cache: 'no-store',
    })
  } catch {
    throw new Error('Could not reach the Python API. Check your connection and try again.')
  }
  const result = (await response.json().catch(() => null)) as (T & { detail?: unknown }) | null
  if (!response.ok) {
    throw new Error(
      typeof result?.detail === 'string'
        ? result.detail
        : `Document processing failed (HTTP ${response.status}).`,
    )
  }
  if (result === null)
    throw new Error('The Python API returned an invalid response. Check its configured address.')
  return result
}

export function postDocuments<Key extends keyof DocumentResponses>(
  endpoint: Key,
  documents: Record<string, StoredDocument>,
): Promise<DocumentResponses[Key]> {
  const data = new FormData()
  for (const [key, document] of Object.entries(documents)) data.append(key, document.pdf, document.name)
  return requestApi(`documents/${endpoint}`, { method: 'POST', body: data })
}

export function cleanText(text: string) {
  return requestApi<TextReport>('documents/clean', {
    method: 'POST',
    body: JSON.stringify({ text }),
    headers: { 'Content-Type': 'application/json' },
  })
}

export function serverOverview() {
  return requestApi<Overview>('analytics/overview')
}
