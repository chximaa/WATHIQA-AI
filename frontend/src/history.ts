import { useEffect, useState } from 'react'
import type { ExecutionSource, Task } from './aiPrompt'
import { getToken } from 'firebase/app-check'
import { firebase } from './firebase'
import { deleteOwned, storageQuery } from './storage'

export interface Entry {
  id: string
  createdAt: number
  documentName: string
  ownerUid: string | null
  task: Task
  model?: string
  evidence?: number[]
  removedCitations?: boolean
  source: ExecutionSource
  text: string
  coverage: number[]
  partial: boolean
}

export const executionLabels: Record<ExecutionSource, string> = {
  on_device: 'On-device AI',
  in_cloud: 'Cloud AI',
}

export function useHistory(uid: string | undefined) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    setEntries([])
    if (!uid) {
      setLoading(false)
      return
    }
    setLoading(true)
    let active = true
    storageQuery<Entry[]>('history', 'readonly', (store) => store.index('ownerUid').getAll(uid))
      .then((items) => {
        if (active) setEntries(items.sort((a, b) => b.createdAt - a.createdAt))
      })
      .catch(() => {
        if (active) setError('Unable to load browser analysis history.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [uid])
  return {
    entries,
    loading,
    error,
    async add(entry: Entry) {
      await storageQuery('history', 'readwrite', (store) => store.add(entry))
      setEntries((previous) => [entry, ...previous])
    },
    async clear() {
      if (uid) await deleteOwned('history', uid)
      setEntries([])
    },
  }
}

async function cloud(uid: string) {
  const firestore = await import('firebase/firestore/lite')
  if (!firebase || firebase.auth.currentUser?.uid !== uid || !navigator.onLine) {
    throw new Error('Connect and sign in to manage Firebase history.')
  }
  await getToken(firebase.appCheck)
  if (firebase.auth.currentUser?.uid !== uid || !navigator.onLine) {
    throw new Error('The Firebase session changed. Sign in and retry.')
  }
  const db = firestore.getFirestore(firebase.app)
  return { ...firestore, db, records: firestore.collection(db, 'users', uid, 'analysis_history') }
}

export async function syncHistory(entry: Entry, uid: string) {
  if (entry.ownerUid !== uid) throw new Error('Only this account’s runs can be synced.')
  const { db, records, runTransaction, doc, serverTimestamp } = await cloud(uid)
  await runTransaction(db, async (tx) => {
    const reference = doc(records, entry.id)
    const snapshot = await tx.get(reference)
    if (!snapshot.exists())
      tx.set(reference, {
        task: entry.task,
        source: entry.source,
        createdAt: serverTimestamp(),
      })
  })
}

export async function loadCloudHistory(uid: string) {
  const { records, getDocs, query, orderBy, limit } = await cloud(uid)
  const snapshot = await getDocs(query(records, orderBy('createdAt', 'desc'), limit(50)))
  return snapshot.docs.map((row) => {
    const value = row.data()
    return {
      id: row.id,
      task: value.task as Task,
      source: value.source as ExecutionSource,
      time: value.createdAt?.toDate() as Date | undefined,
    }
  })
}

export async function clearCloudHistory(uid: string) {
  while (true) {
    const { db, records, getDocs, query, limit, writeBatch } = await cloud(uid)
    const snapshot = await getDocs(query(records, limit(200)))
    if (snapshot.empty) return
    const batch = writeBatch(db)
    for (const row of snapshot.docs) batch.delete(row.ref)
    await batch.commit()
    if (snapshot.size < 200) return
  }
}
