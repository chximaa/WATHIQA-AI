import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { DocumentSelect } from './DocumentTools'
import { Button } from './components/ui/button'
import { tasks, preparePrompt } from './aiPrompt'
import type { Task } from './aiPrompt'
import { aiError, generate } from './hybridAI'
import type { Preference } from './hybridAI'
import { checkLocalAvailability, downloadLocalModel } from './services/geminiNano'
import type { Availability } from './services/geminiNano'
import type { StoredDocument } from './documents'
import type { PdfText } from './pdfText'
import type { Entry } from './history'
import { Result } from './HistoryView'
import { firebase } from './firebase'

const availabilityText: Record<Availability, string> = {
  available: 'Chrome reports that the text model is available.',
  downloadable: 'Chrome can download its on-device model.',
  downloading: 'Chrome reports that the model is downloading.',
  unavailable: 'The on-device text model is unavailable in this browser.',
}

export function useAiAvailability() {
  const [availability, setAvailability] = useState<Availability>()
  const [progress, setProgress] = useState<number>()
  const [error, setError] = useState('')
  const preparation = useRef<AbortController>(null)
  useEffect(() => {
    let active = true
    void checkLocalAvailability().then((value) => {
      if (active) setAvailability(value)
    })
    return () => {
      active = false
      preparation.current?.abort()
    }
  }, [])

  async function refresh() {
    const status = await checkLocalAvailability()
    setAvailability(status)
    return status
  }

  async function download() {
    if (preparation.current) return
    const request = new AbortController()
    preparation.current = request
    setError('')
    setProgress(0)
    try {
      await downloadLocalModel(availability, setProgress, request.signal)
    } catch (cause) {
      if (!request.signal.aborted) setError(aiError(cause))
    } finally {
      await refresh()
      preparation.current = null
      setProgress(undefined)
    }
  }

  return {
    availability,
    progress,
    error,
    refresh,
    download,
    cancelPreparation: () => preparation.current?.abort(),
  }
}

interface Settings {
  uid?: string
  cloudEnabled: boolean
  local: ReturnType<typeof useAiAvailability>
  addHistory: (entry: Entry) => Promise<void>
}

export function Assistant({
  documents,
  initialId = '',
  ...settings
}: Settings & { documents: StoredDocument[]; initialId?: string }) {
  const [selected, setSelected] = useState(initialId)
  const item = documents.find((file) => file.id === selected)
  return (
    <div className="stack">
      <section className="panel detail-panel">
        <h2>Document and model</h2>
        <div className="tool-grid">
          <DocumentSelect label="Document" documents={documents} value={selected} change={setSelected} />
          <div>
            <p role="status">
              {settings.local.availability
                ? availabilityText[settings.local.availability]
                : 'Checking on-device model availability…'}
            </p>
            {settings.local.progress !== undefined ? (
              <div className="inline-actions">
                <progress max={1} value={settings.local.progress} aria-label="On-device model download" />
                <Button variant="secondary" onClick={settings.local.cancelPreparation}>
                  Cancel preparation
                </Button>
              </div>
            ) : (
              (settings.local.availability === 'downloadable' ||
                settings.local.availability === 'downloading') && (
                <Button variant="secondary" onClick={() => void settings.local.download()}>
                  Prepare on-device model
                </Button>
              )
            )}
            {settings.local.error && (
              <p role="alert" className="error-message">
                {settings.local.error}
              </p>
            )}
          </div>
        </div>
        {!firebase && (
          <p>Guest mode supports browser extraction and on-device AI on compatible Chrome devices.</p>
        )}
        {documents.length === 0 && (
          <p>
            <Link className="text-link" to="/app/documents">
              Add a PDF to get started
            </Link>
          </p>
        )}
      </section>
      {item && <AssistantDocument key={item.id} item={item} {...settings} />}
    </div>
  )
}

function AssistantDocument({
  item,
  uid,
  cloudEnabled,
  local,
  addHistory,
}: Settings & { item: StoredDocument }) {
  const [pdf, setPdf] = useState<PdfText>()
  const [reading, setReading] = useState(false)
  const [task, setTask] = useState<Task>('summary')
  const [page, setPage] = useState<number>()
  const [excerpt, setExcerpt] = useState('')
  const [question, setQuestion] = useState('')
  const [preference, setPreference] = useState<Preference>('automatic')
  const [consent, setConsent] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [result, setResult] = useState<Entry>()
  const active = useRef<AbortController>(null)
  const choice = tasks[task]
  const cloudOnly = choice.cloud || preference === 'cloud'
  const needsCloudAuth = cloudOnly && (!firebase || !cloudEnabled || !uid || !consent)
  const hasAvailablePath = cloudOnly
    ? !needsCloudAuth
    : local.availability === 'available' ||
      (preference === 'automatic' && Boolean(firebase && cloudEnabled && uid && consent))
  const selected = pdf?.pages.find((candidate) => candidate.number === page)
  const previewPages = pdf?.pages.filter((candidate) => candidate.text)
  const hasText = Boolean(previewPages?.length)

  useEffect(
    () => () => {
      active.current?.abort()
    },
    [],
  )

  async function extract() {
    setReading(true)
    setError('')
    try {
      const { readPdfText } = await import('./pdfText')
      const extracted = await readPdfText(item.pdf)
      setPdf(extracted)
      setPage(extracted.pages.find((candidate) => candidate.text)?.number)
      if (!extracted.pages.some((candidate) => candidate.text))
        setError('No selectable text. Run OCR on scanned documents before using AI.')
    } catch {
      setError('The browser could not extract text. Check that the PDF opens and is not password protected.')
    } finally {
      setReading(false)
    }
  }

  async function analyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!pdf || active.current) return
    const controller = new AbortController()
    active.current = controller
    // Consent applies to this submitted request and must be renewed for the next one.
    const approved = consent && cloudEnabled
    setConsent(false)
    setPending(true)
    setResult(undefined)
    setError('')
    setNotice('')
    try {
      const availability = await local.refresh()
      if (controller.signal.aborted) return
      if (excerpt.trim() && selected && !selected.text.includes(excerpt.trim())) {
        throw new Error('Paste an exact excerpt from the selected page, or leave the passage empty.')
      }
      const prepared = preparePrompt({
        pdf,
        task,
        question,
        page,
        excerpt,
        cloudSize: cloudOnly,
      })
      // A prefer-on-device request can use the conservative budget on either model.
      const inference = await generate(
        prepared.prompt,
        {
          preference,
          cloudOnly: choice.cloud,
          consent: approved,
          cloudEnabled,
          online: navigator.onLine,
          signedIn: Boolean(uid),
          availability,
          uid,
        },
        controller.signal,
        prepared.coverage,
      )
      if (controller.signal.aborted) return
      const entry: Entry = {
        id: crypto.randomUUID(),
        createdAt: inference.createdAt,
        model: inference.model,
        evidence: inference.evidence,
        removedCitations: inference.removed,
        documentName: item.name,
        ownerUid: uid ?? null,
        task,
        source: inference.source,
        text: inference.text,
        coverage: prepared.coverage,
        partial: prepared.partial,
      }
      setResult(entry)
      try {
        await addHistory(entry)
      } catch {
        if (!controller.signal.aborted)
          setNotice('This result is visible here but could not be saved to browser history.')
      }
    } catch (cause) {
      if (!controller.signal.aborted) setError(aiError(cause))
    } finally {
      if (active.current === controller) active.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  function resetConsent() {
    setConsent(false)
  }

  return (
    <section className="panel detail-panel">
      <h2>Analyze {item.name}</h2>
      {!pdf && (
        <>
          <p>PDF.js extracts selectable text on this device.</p>
          <Button onClick={() => void extract()} disabled={reading}>
            {reading ? 'Reading PDF…' : 'Extract text in browser'}
          </Button>
        </>
      )}
      {pdf && (
        <div className="tool-result">
          <p>
            {pdf.pages.length} pages read in this browser.{' '}
            {pdf.skippedPages > 0 && `${pdf.skippedPages} pages exceeded the processing limit. `}
            {pdf.truncated && 'The final extracted page was shortened. '}
            {pdf.pages.some((candidate) => !candidate.text) &&
              'Pages without selectable text may require OCR.'}
          </p>
          <details>
            <summary>Read extracted text</summary>
            <label className="field">
              Read page
              <select
                value={page ?? ''}
                disabled={pending || !hasText}
                onChange={(event) => {
                  setPage(Number(event.target.value))
                  setExcerpt('')
                  resetConsent()
                }}
              >
                {previewPages?.map((candidate) => (
                  <option value={candidate.number} key={candidate.number}>
                    Page {candidate.number}
                  </option>
                ))}
              </select>
            </label>
            <p className="preserve-text">{selected?.text || 'No selectable text.'}</p>
          </details>
          {hasText && (
            <form className="analysis-form" onSubmit={(event) => void analyze(event)}>
              <div className="tool-grid">
                <label className="field">
                  Task
                  <select
                    disabled={pending}
                    value={task}
                    onChange={(event) => {
                      setTask(event.target.value as Task)
                      setExcerpt('')
                      resetConsent()
                    }}
                  >
                    {Object.entries(tasks).map(([key, definition]) => (
                      <option key={key} value={key}>
                        {definition.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Execution preference
                  <select
                    disabled={pending || choice.cloud}
                    value={choice.cloud ? 'cloud' : preference}
                    onChange={(event) => {
                      setPreference(event.target.value as Preference)
                      resetConsent()
                    }}
                  >
                    <option value="automatic">On-device first</option>
                    <option value="local">On-device only</option>
                    <option value="cloud">Cloud only</option>
                  </select>
                </label>
              </div>
              {choice.needsPage && (
                <>
                  <label className="field">
                    Source page
                    <select
                      disabled={pending}
                      value={page ?? ''}
                      onChange={(event) => {
                        setPage(Number(event.target.value))
                        setExcerpt('')
                        resetConsent()
                      }}
                    >
                      {previewPages?.map((candidate) => (
                        <option value={candidate.number} key={candidate.number}>
                          Page {candidate.number}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    Exact passage from this page (optional)
                    <textarea
                      disabled={pending}
                      maxLength={6000}
                      value={excerpt}
                      onChange={(event) => {
                        setExcerpt(event.target.value)
                        resetConsent()
                      }}
                    />
                  </label>
                </>
              )}
              {task === 'question' && (
                <label className="field">
                  Question
                  <textarea
                    disabled={pending}
                    required
                    maxLength={1200}
                    value={question}
                    onChange={(event) => {
                      setQuestion(event.target.value)
                      resetConsent()
                    }}
                  />
                </label>
              )}
              {firebase && cloudEnabled && uid && (cloudOnly || preference !== 'local') && (
                <label className="consent-box">
                  <input
                    type="checkbox"
                    disabled={pending}
                    checked={consent}
                    onChange={(event) => setConsent(event.target.checked)}
                  />
                  <span>
                    <strong>Allow cloud AI for this request</strong>
                    <small>
                      Selected document excerpts and any question leave this device if Gemini runs in the
                      cloud.
                    </small>
                  </span>
                </label>
              )}
              {firebase && !uid && (
                <p>
                  <Link className="text-link" to="/app/settings">
                    Sign in to use cloud AI
                  </Link>
                </p>
              )}
              {firebase && uid && !cloudEnabled && (
                <p>Cloud AI is blocked in Privacy Center or project settings.</p>
              )}
              <div className="inline-actions">
                <Button type="submit" disabled={pending || !hasAvailablePath}>
                  {pending ? 'Generating…' : 'Generate'}
                </Button>
                {pending && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      const request = active.current
                      request?.abort()
                      active.current = null
                      setPending(false)
                      setNotice('Request cancelled. Any data already transmitted cannot be recalled.')
                    }}
                  >
                    Cancel request
                  </Button>
                )}
              </div>
            </form>
          )}
        </div>
      )}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {result && (
        <section className="generated-result" aria-live="polite">
          <h2>{tasks[result.task].label}</h2>
          <Result key={result.id} entry={result} />
        </section>
      )}
    </section>
  )
}
