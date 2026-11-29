import { useEffect, useId, useRef, useState } from 'react'
import {
  Activity,
  ChevronRight,
  CloudOff,
  FilePlus2,
  FileText,
  Files,
  GitCompareArrows,
  History,
  LayoutGrid,
  LockKeyhole,
  LogOut,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useParams } from 'react-router'
import { Brand } from './components/Brand'
import { Button } from './components/ui/button'
import { Account } from './Account'
import { Assistant, useAiAvailability } from './Assistant'
import { signOut } from 'firebase/auth'
import { displayName, useAccount } from './useAccount'
import { firebase, cloudFeatureEnabled } from './firebase'
import { executionLabels, useHistory } from './history'
import type { Entry } from './history'
import type { Availability } from './services/geminiNano'
import { changeCloudBlock, cloudBlockKey, isCloudBlocked } from './cloudPrivacy'
import { HistoryControls, HistoryView } from './HistoryView'
import { tasks } from './aiPrompt'
import { ComparisonWorkspace, ServerActivity, ServerExtraction } from './DocumentTools'
import { formatSize } from './documents'
import type { StoredDocument } from './documents'
import { useApiHealth, useDocuments } from './useWorkspace'
import type { Connection } from './useWorkspace'

const navigation = [
  { path: '/app', label: 'Dashboard', icon: LayoutGrid },
  { path: '/app/documents', label: 'My Documents', icon: Files },
  { path: '/app/assistant', label: 'AI Assistant', icon: Sparkles },
  { path: '/app/compare', label: 'Compare Documents', icon: GitCompareArrows },
  { path: '/app/history', label: 'History', icon: History },
  { path: '/app/privacy', label: 'Privacy Center', icon: ShieldCheck },
  { path: '/app/settings', label: 'Settings', icon: Settings2 },
]

const connectionLabels: Record<Connection, string> = {
  checking: 'Checking connection',
  connected: 'Connected',
  unavailable: 'API unreachable',
  offline: 'Offline',
}

type Library = ReturnType<typeof useDocuments>

interface WorkspaceProps {
  theme: 'light' | 'dark'
  toggleTheme: () => void
}

function UploadPanel({ library }: { library: Library }) {
  const [dragging, setDragging] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const title = useId()

  return (
    <section className="panel upload-panel" aria-labelledby={title}>
      <div className="panel-heading">
        <h2 id={title}>Upload a document</h2>
        <span className="mini-tag">
          <LockKeyhole size={13} /> Private to you
        </span>
      </div>
      <div
        className={`drop-zone ${dragging ? 'dragging' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          if (!library.busy) setDragging(true)
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
        }}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          const file = event.dataTransfer.files[0]
          if (file && !library.busy) void library.add(file)
        }}
      >
        <span className="upload-icon">
          <UploadCloud size={27} />
        </span>
        <p className="drop-title">Drag and drop a PDF here</p>
        <p className="drop-note">PDF files up to 20 MB</p>
        <Button onClick={() => picker.current?.click()} disabled={library.busy}>
          <Plus size={17} /> Browse files
        </Button>
        <input
          ref={picker}
          type="file"
          hidden
          accept=".pdf,application/pdf"
          aria-label="Upload PDF"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file && !library.busy) void library.add(file)
          }}
        />
      </div>
    </section>
  )
}

function DocumentList({ library, recent = false }: { library: Library; recent?: boolean }) {
  const title = useId()
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  const matches = needle
    ? library.documents.filter((item) => item.name.toLowerCase().includes(needle))
    : library.documents
  const items = recent ? matches.slice(0, 5) : matches

  return (
    <section className="panel documents-panel" aria-labelledby={title}>
      <div className="panel-heading">
        <h2 id={title}>{recent ? 'Recent documents' : 'Document library'}</h2>
        {recent && (
          <Link className="text-link" to="/app/documents">
            View all <ChevronRight size={16} />
          </Link>
        )}
      </div>
      {!recent && library.documents.length > 0 && (
        <label className="library-search">
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            value={query}
            placeholder="Search your documents"
            aria-label="Search your documents"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      )}
      {library.loading ? (
        <p className="empty-state">Loading your library…</p>
      ) : items.length === 0 && needle ? (
        <p className="empty-state">No documents match “{query.trim()}”.</p>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <span className="empty-icon">
            <Files size={22} />
          </span>
          <div>
            <p>Nothing here yet</p>
            <small>Upload a PDF to start your library.</small>
          </div>
        </div>
      ) : (
        <ul className="document-list">
          {items.map((item) => (
            <li key={item.id}>
              <Link to={`/app/documents/${item.id}`} className="document-link">
                <span className="file-icon">
                  <FileText size={20} />
                </span>
                <span>
                  <strong>{item.name}</strong>
                  <small>
                    {formatSize(item.size)} · {new Date(item.addedAt).toLocaleDateString()}
                  </small>
                </span>
              </Link>
              <Button
                variant="ghost"
                disabled={library.busy}
                aria-label={`Delete ${item.name}`}
                onClick={() => void library.remove(item.id)}
              >
                <Trash2 size={17} />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

interface SystemStatus {
  connection: Connection
  retry: () => void
  availability?: Availability
  last?: Entry
}

function SystemPanel({ connection, retry, availability, last }: SystemStatus) {
  const modelStatus = !availability
    ? 'Checking availability'
    : availability === 'available'
      ? 'Chrome model ready'
      : availability === 'downloadable' || availability === 'downloading'
        ? 'Model download needed'
        : firebase
          ? 'No Chrome model'
          : 'Unavailable'
  return (
    <section className="panel system-panel" aria-label="System status">
      <div className="panel-heading">
        <h2>System status</h2>
        <Activity size={19} />
      </div>
      <div className="system-row">
        <span className="status-icon muted">
          <Sparkles size={19} />
        </span>
        <div>
          <strong>Hybrid AI</strong>
          <span>{modelStatus}</span>
        </div>
        {last && (
          <span className="status-pill neutral" title="Most recent analysis">
            {executionLabels[last.source]}
          </span>
        )}
      </div>
      <div className="system-row">
        <span className="status-icon blue">
          <Activity size={19} />
        </span>
        <div>
          <strong>Python API</strong>
          <span role="status">
            <i className={connection === 'connected' ? 'dot dot-green' : 'dot'} />{' '}
            {connectionLabels[connection]}
          </span>
        </div>
        <Button
          variant="ghost"
          aria-label="Refresh API status"
          onClick={retry}
          disabled={connection === 'checking'}
        >
          <RefreshCw size={16} />
        </Button>
      </div>
    </section>
  )
}

function Dashboard({
  library,
  history,
  name,
  ...system
}: SystemStatus & { library: Library; history: ReturnType<typeof useHistory>; name: string }) {
  return (
    <>
      <section className="workspace-hero">
        <div>
          <span className="eyebrow">
            <span /> YOUR DASHBOARD
          </span>
          <h1>
            Welcome back, <em>{name}</em>
          </h1>
          <p>
            Your personal library of PDFs, kept private to your account.
            <br className="desktop-br" /> Add a document or pick up where you left off.
          </p>
        </div>
        <div className="workspace-art" aria-hidden="true">
          <span className="workspace-ring ring-first" />
          <span className="workspace-ring ring-second" />
          <span className="workspace-ring ring-third" />
          <span className="workspace-ring ring-fourth" />
          <span className="workspace-art-file">
            <FileText size={66} strokeWidth={1.3} />
          </span>
          <span className="workspace-art-lock">
            <ShieldCheck size={25} />
          </span>
        </div>
      </section>
      <div className="dashboard-grid">
        <UploadPanel library={library} />
        <SystemPanel {...system} />
        <DocumentList library={library} recent />
        <section className="panel activity-panel">
          <div className="panel-heading">
            <h2>Workspace overview</h2>
            <LayoutGrid size={18} />
          </div>
          <div className="activity-count">
            <span className="status-icon blue">
              <Files size={19} />
            </span>
            <div>
              <strong>{library.loading ? '…' : library.documents.length}</strong>
              <span>Documents in your library</span>
            </div>
          </div>
          <div className="activity-count">
            <span className="status-icon blue">
              <Sparkles size={19} />
            </span>
            <div>
              <strong>{history.loading ? '…' : history.entries.length}</strong>
              <span>Analyses in your history</span>
            </div>
          </div>
          {history.entries[0] && (
            <Link className="text-link" to="/app/history">
              Latest: {tasks[history.entries[0].task].label} <ChevronRight size={16} />
            </Link>
          )}
          <Link className="text-link" to="/app/assistant">
            Analyze a PDF <ChevronRight size={16} />
          </Link>
        </section>
        <ServerActivity />
      </div>
    </>
  )
}

function DocumentPreview({ library }: { library: Library }) {
  const { id } = useParams()
  const document = library.documents.find((item) => item.id === id)
  const [preview, setPreview] = useState<{ file: StoredDocument; url: string }>()

  useEffect(() => {
    if (!document) return
    const url = URL.createObjectURL(document.pdf)
    setPreview({ file: document, url })
    return () => URL.revokeObjectURL(url)
  }, [document])

  if (library.loading) return <p>Loading document…</p>
  if (!document)
    return (
      <PageCard
        icon={Files}
        title="Document unavailable"
        description="This PDF could not be found in your library."
      />
    )
  const url = preview?.file === document ? preview.url : undefined

  return (
    <>
      <PageHeading
        title={document.name}
        description={`${formatSize(document.size)} · Stored privately on this device`}
      />
      {url && (
        <section className="panel preview-panel">
          <div className="panel-heading">
            <h2>PDF preview</h2>
            <div className="preview-actions">
              <Link className="text-link" to={`/app/assistant/${document.id}`}>
                Analyze PDF
              </Link>
              <a className="text-link" href={url} download={document.name}>
                Download PDF
              </a>
            </div>
          </div>
          <iframe title={`PDF preview of ${document.name}`} src={url} />
        </section>
      )}
      <ServerExtraction key={document.id} item={document} />
    </>
  )
}

function PageHeading({ title, description }: { title: string; description: string }) {
  return (
    <header className="page-heading">
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
  )
}

function PageCard({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Files
  title: string
  description: string
}) {
  return (
    <>
      <PageHeading title={title} description={description} />
      <section className="panel placeholder-panel">
        <span className="upload-icon">
          <Icon size={25} />
        </span>
        <Link className="button button-secondary" to="/app/documents">
          Open document library
        </Link>
      </section>
    </>
  )
}

function Privacy({
  library,
  history,
  blocked,
  setBlocked,
  privacyError,
  uid,
}: {
  library: Library
  history: ReturnType<typeof useHistory>
  blocked: boolean
  setBlocked: (value: boolean) => void
  privacyError: string
  uid?: string
}) {
  const [confirmClear, setConfirmClear] = useState(false)
  return (
    <>
      <PageHeading
        title="Privacy Center"
        description="See where your PDFs are stored and manage the copies on this device."
      />
      <div className="privacy-grid">
        <section className="panel detail-panel">
          <span className="feature-icon">
            <LockKeyhole size={22} />
          </span>
          <h2>Browser storage</h2>
          <p>
            PDFs are saved in IndexedDB for this site and kept separate for each signed-in account. They are
            not encrypted, so anyone with access to this device’s browser profile could still read the raw
            storage.
          </p>
          <Link className="text-link" to="/app/documents">
            Manage individual PDFs <ChevronRight size={16} />
          </Link>
        </section>
        <section className="panel detail-panel">
          <span className="feature-icon">
            <CloudOff size={22} />
          </span>
          <h2>AI processing</h2>
          <p>
            On-device AI processes selected text in Chrome. A cloud run sends selected excerpts and your
            question to Firebase AI Logic after you approve that request.
          </p>
          <label className="consent-box privacy-switch">
            <input type="checkbox" checked={blocked} onChange={(event) => setBlocked(event.target.checked)} />
            <span>Block cloud AI on this browser</span>
          </label>
          {privacyError && (
            <p role="alert" className="error-message">
              {privacyError}
            </p>
          )}
          {history.entries[0] && <p>Latest execution: {executionLabels[history.entries[0].source]}.</p>}
        </section>
      </div>
      <section className="panel detail-panel storage-actions">
        <h2>Clear document library</h2>
        <p>
          Remove every PDF in your library on this device. Other accounts’ libraries are not affected. Saved
          analyses can be cleared below.
        </p>
        {confirmClear ? (
          <div className="inline-actions" role="group" aria-label="Confirm library deletion">
            <Button
              className="danger-button"
              disabled={library.busy}
              onClick={async () => {
                await library.clear()
                setConfirmClear(false)
              }}
            >
              Delete all PDFs
            </Button>
            <Button variant="secondary" onClick={() => setConfirmClear(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            variant="secondary"
            disabled={library.documents.length === 0 || library.busy}
            onClick={() => setConfirmClear(true)}
          >
            <Trash2 size={16} /> Clear library
          </Button>
        )}
      </section>
      <HistoryControls key={uid ?? 'guest'} history={history} uid={uid} />
    </>
  )
}

function AssistantRoute({ settings }: { settings: Parameters<typeof Assistant>[0] }) {
  const { documentId } = useParams()
  return (
    <Assistant
      key={`${settings.uid ?? 'guest'}-${documentId ?? 'select'}`}
      {...settings}
      initialId={documentId}
    />
  )
}

export function Workspace({ theme, toggleTheme }: WorkspaceProps) {
  const account = useAccount()
  const uid = account.user?.uid
  const library = useDocuments(uid)
  const { connection, retry } = useApiHealth()
  const history = useHistory(uid)
  const local = useAiAvailability()
  const name = account.user ? displayName(account.user) : ''
  const [signingOut, setSigningOut] = useState(false)
  async function logOut() {
    if (!firebase) return
    setSigningOut(true)
    try {
      await signOut(firebase.auth)
    } catch {
      setSigningOut(false)
    }
  }
  const [remoteCloud, setRemoteCloud] = useState(false)
  const [blocked, setBlocked] = useState(isCloudBlocked)
  const [privacyError, setPrivacyError] = useState('')
  function saveCloudBlock(value: boolean) {
    const saved = changeCloudBlock(value)
    setBlocked(isCloudBlocked())
    setPrivacyError(
      saved ? '' : 'Browser storage could not save this change. Cloud AI is blocked in this tab.',
    )
  }
  useEffect(() => {
    const read = (event: StorageEvent) => {
      if (event.key === cloudBlockKey || event.key === null) setBlocked(isCloudBlocked())
    }
    window.addEventListener('storage', read)
    return () => window.removeEventListener('storage', read)
  }, [])
  useEffect(() => {
    if (!firebase || !uid) return
    let active = true
    const app = firebase.app
    const check = () => {
      void cloudFeatureEnabled(app)
        .then((value) => {
          if (active) setRemoteCloud(value)
        })
        .catch(() => {
          if (active) setRemoteCloud(false)
        })
    }
    check()
    window.addEventListener('online', check)
    return () => {
      active = false
      window.removeEventListener('online', check)
    }
  }, [uid])
  const settings = {
    documents: library.documents,
    uid,
    cloudEnabled: !blocked && remoteCloud,
    local,
    addHistory: history.add,
  }
  const [navigationOpen, setNavigationOpen] = useState(false)
  const { pathname } = useLocation()
  const activePage = navigation.find(
    ({ path }) => pathname === path || (path !== '/app' && pathname.startsWith(path + '/')),
  )
  const pageLabel = activePage?.label ?? 'Workspace'
  const ThemeIcon = theme === 'light' ? Moon : Sun
  const MenuIcon = navigationOpen ? X : Menu

  useEffect(() => {
    document.title = `${pageLabel} — WATHIQA AI`
  }, [pageLabel])

  return (
    <div className="workspace">
      <a className="skip-link" href="#workspace-content">
        Skip to content
      </a>
      <aside className={`sidebar ${navigationOpen ? 'nav-open' : ''}`} id="workspace-nav">
        <Brand />
        <nav aria-label="Workspace navigation">
          <div className="nav-group">
            <p>WORKSPACE</p>
            {navigation.slice(0, 5).map(({ path, label, icon: Icon }) => (
              <NavLink key={path} to={path} end={path === '/app'} onClick={() => setNavigationOpen(false)}>
                <Icon size={19} /> {label}
              </NavLink>
            ))}
          </div>
          <div className="nav-group">
            <p>PREFERENCES</p>
            {navigation.slice(5).map(({ path, label, icon: Icon }) => (
              <NavLink key={path} to={path} onClick={() => setNavigationOpen(false)}>
                <Icon size={19} /> {label}
              </NavLink>
            ))}
          </div>
        </nav>
        <Link className="sidebar-footer" to="/app/privacy">
          <span className="feature-icon">
            <ShieldCheck size={19} />
          </span>
          <span>
            <strong>Private workspace</strong>
            <small>Only your account can see your PDFs</small>
          </span>
        </Link>
      </aside>
      <div className="workspace-body">
        <header className="topbar">
          <div className="breadcrumbs">
            <Button
              className="menu-toggle"
              variant="ghost"
              aria-label={navigationOpen ? 'Close navigation' : 'Open navigation'}
              aria-expanded={navigationOpen}
              aria-controls="workspace-nav"
              onClick={() => setNavigationOpen(!navigationOpen)}
            >
              <MenuIcon size={21} />
            </Button>
            <span className="breadcrumb-root">Workspace</span>
            <ChevronRight className="breadcrumb-root" size={15} />
            <strong>{pageLabel}</strong>
          </div>
          <div className="topbar-actions">
            {connection === 'offline' && (
              <span className="mini-tag" role="status">
                Offline
              </span>
            )}
            <span className="user-chip" title={account.user?.email ?? undefined}>
              <span className="user-avatar" aria-hidden="true">
                {name.slice(0, 1).toUpperCase()}
              </span>
              <span className="user-name">{name}</span>
            </span>
            <Button
              variant="ghost"
              className="theme-toggle"
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              onClick={toggleTheme}
            >
              <ThemeIcon size={20} />
            </Button>
            <Button variant="ghost" aria-label="Log out" disabled={signingOut} onClick={() => void logOut()}>
              <LogOut size={19} />
            </Button>
          </div>
        </header>
        <main id="workspace-content" className="workspace-content">
          {library.error && (
            <div className="error-message" role="alert">
              {library.error}
            </div>
          )}
          <Routes>
            <Route
              index
              element={
                <Dashboard
                  library={library}
                  history={history}
                  name={name}
                  connection={connection}
                  retry={retry}
                  availability={local.availability}
                  last={history.entries[0]}
                />
              }
            />
            <Route
              path="documents"
              element={
                <>
                  <PageHeading
                    title="My Documents"
                    description="Add PDFs to your personal library, then open, search, or delete them."
                  />
                  <div className="stack">
                    <UploadPanel library={library} />
                    <DocumentList library={library} />
                  </div>
                </>
              }
            />
            <Route path="documents/:id" element={<DocumentPreview library={library} />} />
            <Route
              path="assistant/:documentId?"
              element={
                <>
                  <PageHeading
                    title="AI Assistant"
                    description="Summarize, explain, or ask questions about selectable PDF text."
                  />
                  <AssistantRoute settings={settings} />
                </>
              }
            />
            <Route
              path="compare"
              element={
                <>
                  <PageHeading
                    title="Compare Documents"
                    description="Review added, removed, and revised text blocks."
                  />
                  <ComparisonWorkspace documents={library.documents} />
                </>
              }
            />
            <Route
              path="history"
              element={
                <>
                  <PageHeading
                    title="History"
                    description="Review results and their reported execution source."
                  />
                  <HistoryView key={uid ?? 'guest'} history={history} uid={uid} />
                </>
              }
            />
            <Route
              path="history/firebase"
              element={
                account.loading ? (
                  <p role="status">Checking your account…</p>
                ) : uid ? (
                  <>
                    <PageHeading
                      title="Firebase history"
                      description="Manage metadata synced by this account."
                    />
                    <HistoryView key={uid} history={history} uid={uid} cloudOnly />
                  </>
                ) : (
                  <Navigate to="/app/settings" replace />
                )
              }
            />
            <Route
              path="privacy"
              element={
                <Privacy
                  library={library}
                  history={history}
                  blocked={blocked}
                  setBlocked={saveCloudBlock}
                  privacyError={privacyError}
                  uid={uid}
                />
              }
            />
            <Route
              path="settings"
              element={
                <>
                  <PageHeading title="Settings" description="Set the appearance of this workspace." />
                  <div className="stack">
                    <section className="panel detail-panel">
                      <h2>Appearance</h2>
                      <p>Current theme: {theme}.</p>
                      <Button variant="secondary" onClick={toggleTheme}>
                        <ThemeIcon size={17} /> Switch theme
                      </Button>
                    </section>
                    <Account account={account} />
                  </div>
                </>
              }
            />
            <Route
              path="*"
              element={
                <PageCard
                  icon={FilePlus2}
                  title="Page unavailable"
                  description="Choose a workspace page from the navigation menu."
                />
              }
            />
          </Routes>
        </main>
      </div>
    </div>
  )
}
