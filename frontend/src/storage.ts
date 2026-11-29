function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('wathiqa-workspace', 3)
    request.onupgradeneeded = () => {
      const db = request.result
      const tx = request.transaction!
      const documents = db.objectStoreNames.contains('documents')
        ? tx.objectStore('documents')
        : db.createObjectStore('documents', { keyPath: 'id' })
      // Every document is stored under its owner's uid so accounts on one browser stay separate.
      if (!documents.indexNames.contains('ownerUid')) documents.createIndex('ownerUid', 'ownerUid')
      const history = db.objectStoreNames.contains('history')
        ? tx.objectStore('history')
        : db.createObjectStore('history', { keyPath: 'id' })
      if (!history.indexNames.contains('ownerUid')) history.createIndex('ownerUid', 'ownerUid')
    }
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
    request.onblocked = () =>
      reject(new Error('Close other WATHIQA tabs and reload to upgrade browser storage.'))
    request.onerror = () => reject(request.error)
  })
}

export async function storageQuery<T>(
  table: 'documents' | 'history',
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDatabase()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(table, mode)
      const request = operation(tx.objectStore(table))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error ?? new Error('Browser storage transaction was interrupted.'))
    })
  } finally {
    db.close()
  }
}

/** Deletes every record of a store that belongs to one owner, leaving other accounts untouched. */
export async function deleteOwned(table: 'documents' | 'history', uid: string): Promise<void> {
  const db = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(table, 'readwrite')
      const cursor = tx.objectStore(table).index('ownerUid').openKeyCursor(IDBKeyRange.only(uid))
      cursor.onsuccess = () => {
        const row = cursor.result
        if (!row) return
        tx.objectStore(table).delete(row.primaryKey)
        row.continue()
      }
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Error('Browser storage transaction was interrupted.'))
    })
  } finally {
    db.close()
  }
}
