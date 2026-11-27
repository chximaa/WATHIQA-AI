import { useId, useState } from 'react'
import { Link } from 'react-router'
import { Button } from './components/ui/button'
import { cleanText, postDocuments, serverOverview } from './documentApi'
import type { Comparison, DocumentMetadata, Fact, Overview, Report, TextReport } from './documentApi'
import type { StoredDocument } from './documents'

export function DocumentSelect({
  documents,
  label,
  value,
  change,
}: {
  documents: StoredDocument[]
  label: string
  value: string
  change: (id: string) => void
}) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => change(event.target.value)}>
        <option value="">Select a PDF</option>
        {documents.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
    </div>
  )
}

export function ServerExtraction({ item }: { item: StoredDocument }) {
  const [report, setReport] = useState<Report>()
  const [metadata, setMetadata] = useState<DocumentMetadata>()
  const [pending, setPending] = useState<'extract' | 'metadata'>()
  const [error, setError] = useState('')
  async function run(action: 'extract' | 'metadata') {
    setError('')
    setPending(action)
    try {
      if (action === 'extract') {
        const data = await postDocuments('extract', { file: item })
        setReport(data)
        setMetadata(data.metadata)
      } else {
        setMetadata(await postDocuments('metadata', { file: item }))
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to extract this PDF.')
    } finally {
      setPending(undefined)
    }
  }

  return (
    <section className="panel detail-panel">
      <h2>Python extraction</h2>
      <p>
        This sends a copy of the PDF to the Python API for text, metadata, and pattern matching. The API
        processes the request without saving the PDF.
      </p>
      <div className="inline-actions">
        <Button onClick={() => void run('extract')} disabled={Boolean(pending)}>
          {pending === 'extract' ? 'Extracting…' : 'Send PDF to Python API'}
        </Button>
        <Button variant="secondary" onClick={() => void run('metadata')} disabled={Boolean(pending)}>
          {pending === 'metadata' ? 'Loading metadata…' : 'Read metadata with Python API'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="error-message">
          {error}
        </p>
      )}
      {metadata && <MetadataSummary metadata={metadata} />}
      {report && (
        <div className="tool-result" aria-live="polite">
          {report.analysis.language && (
            <p>
              Likely language:{' '}
              {new Intl.DisplayNames(['en'], { type: 'language' }).of(report.analysis.language)}
            </p>
          )}
          <p>Repeated text blocks: {report.analysis.duplicate_paragraphs}</p>
          <details open>
            <summary>Pattern-matched facts</summary>
            <Facts facts={report.analysis.facts} empty="No matching dates, contact details, or references." />
          </details>
          <details>
            <summary>Extracted text</summary>
            {report.pages.map((page) => (
              <div className="extracted-page" key={page.number}>
                <h3>Page {page.number}</h3>
                <p className="preserve-text">
                  {page.text || (page.ocr_required ? 'OCR required.' : 'No selectable text.')}
                </p>
              </div>
            ))}
          </details>
        </div>
      )}
      <TextCleanup />
    </section>
  )
}

export function ComparisonWorkspace({ documents }: { documents: StoredDocument[] }) {
  const [beforeId, setBefore] = useState('')
  const [afterId, setAfter] = useState('')
  const [result, setResult] = useState<{ report: Comparison; names: [string, string] }>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const before = documents.find((item) => item.id === beforeId)
  const after = documents.find((item) => item.id === afterId)
  async function run() {
    if (!before || !after || before.id === after.id) return
    setError('')
    setResult(undefined)
    setPending(true)
    try {
      const report = await postDocuments('compare', { before, after })
      setResult({ report, names: [before.name, after.name] })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to compare these PDFs.')
    } finally {
      setPending(false)
    }
  }
  return (
    <div className="stack">
      <section className="panel detail-panel">
        <h2>Choose two versions</h2>
        <p>
          The Python API compares selectable text. Selecting Compare sends both PDFs to the API for this
          request.
        </p>
        {documents.length < 2 && (
          <p>
            <Link className="text-link" to="/app/documents">
              Add PDFs to your library
            </Link>
          </p>
        )}
        <div className="tool-grid">
          <DocumentSelect label="Original PDF" documents={documents} value={beforeId} change={setBefore} />
          <DocumentSelect label="Revised PDF" documents={documents} value={afterId} change={setAfter} />
        </div>
        <Button disabled={!before || !after || before.id === after.id || pending} onClick={() => void run()}>
          {pending ? 'Comparing…' : 'Compare with Python API'}
        </Button>
        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}
      </section>
      {result && (
        <section className="panel detail-panel" aria-live="polite">
          <h2>Comparison report</h2>
          <p>
            {result.names[0]} → {result.names[1]}
          </p>
          {result.report.incomplete && <p>Some pages require OCR. Only selectable text was compared.</p>}
          <dl className="metrics">
            <div>
              <dt>Word similarity</dt>
              <dd>{Math.round(result.report.similarity * 100)}%</dd>
            </div>
            <div>
              <dt>Added</dt>
              <dd>{result.report.added}</dd>
            </div>
            <div>
              <dt>Removed</dt>
              <dd>{result.report.removed}</dd>
            </div>
            <div>
              <dt>Modified</dt>
              <dd>{result.report.modified}</dd>
            </div>
          </dl>
          {(result.report.added_facts.length > 0 || result.report.removed_facts.length > 0) && (
            <details open>
              <summary>Changed dates and other matched facts</summary>
              <div className="tool-grid">
                <div className="diff-before">
                  <h3>Removed</h3>
                  <Facts facts={result.report.removed_facts} empty="No removed facts." />
                </div>
                <div className="diff-after">
                  <h3>Added</h3>
                  <Facts facts={result.report.added_facts} empty="No added facts." />
                </div>
              </div>
            </details>
          )}
          {result.report.changes.length === 0 && <p>No changes in selectable text blocks.</p>}
          {result.report.changes.map((change, index) => (
            <details key={index}>
              <summary>
                {change.kind} · Change {index + 1}
              </summary>
              <div className="tool-grid">
                {change.before.length > 0 && (
                  <div className="diff-before">
                    <h3>Original</h3>
                    <p className="preserve-text">{change.before.join('\n\n')}</p>
                  </div>
                )}
                {change.after.length > 0 && (
                  <div className="diff-after">
                    <h3>Revised</h3>
                    <p className="preserve-text">{change.after.join('\n\n')}</p>
                  </div>
                )}
              </div>
            </details>
          ))}
          {result.report.truncated && <p>The report shows the first 200 changes.</p>}
          <details>
            <summary>Page similarity</summary>
            <p>Compares pages at the same position.</p>
            <ul className="fact-list">
              {result.report.pages.map(({ page, similarity }) => (
                <li key={page}>
                  Page {page} · {similarity === null ? 'Unavailable' : `${Math.round(similarity * 100)}%`}
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}
    </div>
  )
}

function Facts({ facts, empty }: { facts: Fact[]; empty: string }) {
  return facts.length === 0 ? (
    <p>{empty}</p>
  ) : (
    <ul className="fact-list">
      {facts.map(({ kind, value, page }) => (
        <li key={`${kind}-${value}-${page}`}>
          <strong>{kind}</strong> {value} {page !== null && <small>Page {page}</small>}
        </li>
      ))}
    </ul>
  )
}

function MetadataSummary({ metadata }: { metadata: DocumentMetadata }) {
  return (
    <div className="tool-result" aria-live="polite">
      <h3>PDF metadata</h3>
      <dl className="metrics">
        <div>
          <dt>Pages</dt>
          <dd>{metadata.pages}</dd>
        </div>
        <div>
          <dt>Words</dt>
          <dd>{metadata.words}</dd>
        </div>
        <div>
          <dt>Characters</dt>
          <dd>{metadata.characters}</dd>
        </div>
      </dl>
      {metadata.empty_pages.length > 0 && <p>Empty pages: {metadata.empty_pages.join(', ')}</p>}
      {metadata.ocr_required && <p>Some pages contain images without selectable text and require OCR.</p>}
      <details>
        <summary>PDF properties</summary>
        <dl className="metadata-list">
          {Object.entries(metadata.properties).map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  )
}

function TextCleanup() {
  const [text, setText] = useState('')
  const [result, setResult] = useState<TextReport>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function run() {
    setPending(true)
    setError('')
    setResult(undefined)
    try {
      setResult(await cleanText(text))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to normalize this text.')
    } finally {
      setPending(false)
    }
  }
  return (
    <details>
      <summary>Clean a text excerpt</summary>
      <p>This sends only the text entered below to the Python API.</p>
      <label className="field">
        Text to clean
        <textarea
          maxLength={20_000}
          value={text}
          disabled={pending}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <Button variant="secondary" disabled={!text.trim() || pending} onClick={() => void run()}>
        {pending ? 'Cleaning…' : 'Send excerpt to Python API'}
      </Button>
      {error && (
        <p role="alert" className="error-message">
          {error}
        </p>
      )}
      {result && (
        <div className="tool-result" aria-live="polite">
          <h3>Normalized text</h3>
          <p className="preserve-text">{result.text}</p>
          <p>Repeated blocks: {result.duplicate_paragraphs}</p>
          <Facts facts={result.facts} empty="No matching dates, contact details, or references." />
        </div>
      )}
    </details>
  )
}

export function ServerActivity() {
  const [overview, setOverview] = useState<Overview>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function load() {
    setError('')
    setPending(true)
    try {
      setOverview(await serverOverview())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load server activity.')
    } finally {
      setPending(false)
    }
  }
  return (
    <section className="panel detail-panel">
      <h2>Python API activity</h2>
      <p>Aggregate counters for the active API process.</p>
      <Button variant="secondary" disabled={pending} onClick={() => void load()}>
        {pending ? 'Loading…' : 'Load API activity'}
      </Button>
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      {overview && (
        <dl className="metrics" aria-live="polite">
          <div>
            <dt>Extractions</dt>
            <dd>{overview.extracted}</dd>
          </div>
          <div>
            <dt>Comparisons</dt>
            <dd>{overview.compared}</dd>
          </div>
          <div>
            <dt>Pages processed</dt>
            <dd>{overview.pages_processed}</dd>
          </div>
        </dl>
      )}
    </section>
  )
}
