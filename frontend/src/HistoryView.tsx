import { useState } from 'react'
import { Link } from 'react-router'
import { checkCitations } from './hybridAI'
import { tasks } from './aiPrompt'
import { Button } from './components/ui/button'
import { clearCloudHistory, executionLabels, loadCloudHistory, syncHistory } from './history'
import type { Entry, useHistory } from './history'
import { firebase } from './firebase'

export function Result({ entry }: { entry: Entry }) {
  const [checked, setChecked] = useState<number[]>([])
  const citations = checkCitations(entry.text, entry.coverage)
  const checklist =
    entry.task === 'checklist' &&
    citations.text.split(/\r?\n/).some((line) => /^\s*[-*]\s*\[ \]\s+/.test(line))
  return (
    <div className="tool-result">
      <p>
        <span className="mini-tag">{executionLabels[entry.source]}</span>
        {entry.model && <> · {entry.model}</>}
      </p>
      {entry.partial && (
        <p>The request used partial source text. Review the original PDF for omitted material.</p>
      )}
      {(entry.removedCitations || citations.removed) && (
        <p role="status">References to pages outside the supplied excerpts were removed.</p>
      )}
      {checklist ? (
        <div className="checklist">
          {citations.text.split(/\r?\n/).map((line, index) => {
            const item = /^\s*[-*]\s*\[ \]\s+(.*)/.exec(line)
            if (!item) return line.trim() ? <p key={index}>{line}</p> : null
            return (
              <label key={index}>
                <input
                  type="checkbox"
                  checked={checked.includes(index)}
                  onChange={(event) => {
                    const done = event.currentTarget.checked
                    setChecked((previous) =>
                      done ? [...previous, index] : previous.filter((value) => value !== index),
                    )
                  }}
                />
                {item[1]}
              </label>
            )
          })}
        </div>
      ) : (
        <p className="preserve-text">{citations.text}</p>
      )}
      <details>
        <summary>Source pages in the request</summary>
        {citations.evidence.length > 0 && <p>Cited pages {citations.evidence.join(', ')}</p>}
        <p>{entry.coverage.join(', ')}</p>
      </details>
    </div>
  )
}

export function HistoryView({
  history,
  uid,
  cloudOnly = false,
}: {
  history: ReturnType<typeof useHistory>
  uid?: string
  cloudOnly?: boolean
}) {
  const [cloudItems, setCloudItems] = useState<Awaited<ReturnType<typeof loadCloudHistory>>>()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  async function send(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await action()
    } catch {
      setError(
        'Unable to manage Firebase history. Check your connection, account, and App Check configuration.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      {!cloudOnly && (
        <section className="panel detail-panel">
          <h2>Saved in this browser</h2>
          {history.error && <p role="alert">{history.error}</p>}
          {history.loading ? (
            <p role="status">Loading local history…</p>
          ) : history.entries.length === 0 ? (
            <p>
              No saved analyses yet.{' '}
              <Link className="text-link" to="/app/assistant">
                Open AI Assistant
              </Link>
            </p>
          ) : (
            history.entries.map((entry) => (
              <details key={entry.id}>
                <summary>
                  {tasks[entry.task].label} · {entry.documentName} ·{' '}
                  {new Date(entry.createdAt).toLocaleDateString()}
                </summary>
                <Result entry={entry} />
                {uid && entry.ownerUid === uid && (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      void send(async () => {
                        await syncHistory(entry, uid)
                        setStatus('Analysis metadata synced.')
                      })
                    }
                  >
                    Sync metadata to Firebase
                  </Button>
                )}
              </details>
            ))
          )}
          {status && <p role="status">{status}</p>}
          {error && (
            <p role="alert" className="error-message">
              {error}
            </p>
          )}
        </section>
      )}
      {firebase && (
        <section className="panel detail-panel">
          <h2>Firebase history</h2>
          <p>
            Synced records contain the task type, execution source, and sync time. PDF names, excerpts,
            prompts, and responses stay in this browser.
          </p>
          {uid && !cloudOnly ? (
            <p>
              <Link className="text-link" to="/app/history/firebase">
                Open Firebase history
              </Link>
            </p>
          ) : uid ? (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() =>
                void send(async () => {
                  setCloudItems(await loadCloudHistory(uid))
                })
              }
            >
              Load Firebase history
            </Button>
          ) : (
            <p>
              <Link className="text-link" to="/app/settings">
                Sign in to view records
              </Link>
            </p>
          )}
          {cloudItems &&
            (cloudItems.length === 0 ? (
              <p>No synced analyses.</p>
            ) : (
              <ul className="fact-list">
                {cloudItems.map((item) => (
                  <li key={item.id}>
                    {tasks[item.task]?.label ?? 'Analysis'} · {executionLabels[item.source]} ·{' '}
                    {item.time?.toLocaleString()}
                  </li>
                ))}
              </ul>
            ))}
        </section>
      )}
    </div>
  )
}

export function HistoryControls({ history, uid }: { history: ReturnType<typeof useHistory>; uid?: string }) {
  const [confirm, setConfirm] = useState<'local' | 'cloud'>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  async function clear() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (confirm === 'cloud' && uid) {
        await clearCloudHistory(uid)
        setMessage('Firebase history cleared.')
      } else if (confirm === 'local') {
        await history.clear()
        setMessage('Browser history cleared.')
      }
      setConfirm(undefined)
    } catch {
      setError('Unable to clear this history. Check browser storage or the Firebase connection.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="panel detail-panel storage-actions">
      <h2>Analysis history</h2>
      <p>Browser history includes AI responses. Firebase history contains metadata you chose to sync.</p>
      <div className="inline-actions">
        {!confirm ? (
          <>
            <Button
              variant="secondary"
              disabled={history.loading || history.entries.length === 0}
              onClick={() => setConfirm('local')}
            >
              Clear browser history
            </Button>
            {uid && (
              <Button variant="secondary" onClick={() => setConfirm('cloud')}>
                Clear Firebase history
              </Button>
            )}
          </>
        ) : (
          <>
            <Button className="danger-button" disabled={busy} onClick={() => void clear()}>
              Delete {confirm === 'local' ? 'browser' : 'Firebase'} history
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setConfirm(undefined)}>
              Cancel
            </Button>
          </>
        )}
      </div>
      {message && <p role="status">{message}</p>}
      {error && (
        <p role="alert" className="error-message">
          {error}
        </p>
      )}
    </section>
  )
}
