import { useEffect, useState } from 'react'
import { apiOrigin } from './documentApi'
import { clearDocuments, listDocuments, removeDocument, saveDocument } from './documents'
import type { StoredDocument } from './documents'

export function useDocuments() {
  const [documents, setDocuments] = useState<StoredDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const saved = await listDocuments()
        if (active) setDocuments(saved)
      } catch {
        if (active) setError('The document library could not be loaded. Check your browser storage settings.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  async function change(operation: () => Promise<void>, fallback: string) {
    setBusy(true)
    setError('')
    try {
      await operation()
    } catch (cause) {
      setError(cause instanceof Error && !(cause instanceof DOMException) ? cause.message : fallback)
    } finally {
      setBusy(false)
    }
  }

  return {
    documents,
    loading,
    busy: busy || loading,
    error,
    add: (file: File) =>
      change(async () => {
        const item = await saveDocument(file)
        setDocuments((previous) => [item, ...previous])
      }, 'Unable to save your PDF. Check available browser storage.'),
    remove: (id: string) =>
      change(async () => {
        await removeDocument(id)
        setDocuments((previous) => previous.filter((item) => item.id !== id))
      }, 'Unable to delete this document.'),
    clear: () =>
      change(async () => {
        await clearDocuments()
        setDocuments([])
      }, 'Unable to clear the document library.'),
  }
}

export type Connection = 'checking' | 'connected' | 'unavailable' | 'offline'

export function useApiHealth() {
  const [connection, setConnection] = useState<Connection>('checking')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let request: AbortController | undefined
    async function check() {
      request?.abort()
      if (!navigator.onLine) {
        setConnection('offline')
        return
      }
      const controller = new AbortController()
      request = controller
      const timeout = window.setTimeout(() => controller.abort('timeout'), 5000)
      setConnection('checking')
      try {
        const response = await fetch(`${apiOrigin}/api/health`, {
          cache: 'no-store',
          signal: controller.signal,
        })
        const data = response.ok ? ((await response.json()) as unknown) : null
        const connected =
          typeof data === 'object' &&
          data !== null &&
          'status' in data &&
          data.status === 'ok' &&
          'service' in data &&
          data.service === 'wathiqa-api'
        if (!controller.signal.aborted) setConnection(connected ? 'connected' : 'unavailable')
      } catch {
        if (!controller.signal.aborted || controller.signal.reason === 'timeout') setConnection('unavailable')
      } finally {
        window.clearTimeout(timeout)
      }
    }

    void check()
    window.addEventListener('online', check)
    window.addEventListener('offline', check)
    return () => {
      request?.abort()
      window.removeEventListener('online', check)
      window.removeEventListener('offline', check)
    }
  }, [attempt])
  return { connection, retry: () => setAttempt((previous) => previous + 1) }
}

type Theme = 'light' | 'dark'

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return localStorage.getItem('wathiqa-theme') === 'dark' ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('wathiqa-theme', theme)
    } catch {
      // Keep the current theme for this session even if storage is blocked.
    }
  }, [theme])
  return { theme, setTheme }
}
