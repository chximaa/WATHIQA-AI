import { Cloud, Cpu, FileText, Files, LockKeyhole, ScanLine, ShieldCheck } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { Link } from 'react-router'
import { Brand } from './components/Brand'
import { useAccount } from './useAccount'

const features = [
  {
    icon: ScanLine,
    title: 'Review important documents',
    text: 'Keep your PDFs in one library and reopen the original page whenever you need it.',
  },
  {
    icon: Files,
    title: 'Work with multiple PDFs',
    text: 'Send two versions to the Python API when you want a text comparison.',
  },
  {
    icon: ShieldCheck,
    title: 'Keep files in your browser',
    text: 'Add, preview, and remove documents on this device. You choose which PDFs to send for server processing.',
  },
]

export function Landing() {
  const reducedMotion = useReducedMotion()
  const { user } = useAccount()

  return (
    <div className="landing">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="marketing-nav">
        <div className="marketing-container">
          <Brand />
          <nav aria-label="Product">
            <a href="#features">Features</a>
            <a href="#hybrid">Hybrid AI</a>
            <a href="#privacy">Privacy</a>
          </nav>
          <div className="nav-actions">
            {user ? (
              <Link className="button button-primary" to="/app">
                Go to dashboard
              </Link>
            ) : (
              <>
                <Link className="button button-ghost" to="/auth?mode=login">
                  Log in
                </Link>
                <Link className="button button-primary" to="/auth?mode=signup">
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      <main id="main">
        <section className="marketing-hero">
          <div className="marketing-container hero-grid">
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
            >
              <p className="eyebrow">PRIVATE DOCUMENT WORKSPACE</p>
              <h1>
                Understand your
                <br className="hero-break" /> documents <em>anywhere.</em>
              </h1>
              <p className="hero-lead">
                A single workspace for the PDFs that matter, built for on-device AI and consent-based cloud
                analysis.
              </p>
              <div className="hero-actions">
                <Link className="button button-primary" to={user ? '/app' : '/auth?mode=signup'}>
                  {user ? 'Go to dashboard' : 'Get started'}
                </Link>
                <a className="button button-secondary" href="#hybrid">
                  Explore hybrid AI
                </a>
              </div>
              <p className="hero-caption">
                <LockKeyhole size={15} /> PDFs are stored in your browser by default.
              </p>
            </motion.div>
            <div className="hero-art" aria-hidden="true">
              <div className="orbit orbit-one" />
              <div className="orbit orbit-two" />
              <div className="orbit orbit-three" />
              <div className="art-document-back" />
              <div className="art-document">
                <span className="art-file">
                  <FileText size={32} />
                </span>
                <span className="art-line title-line" />
                <span className="art-line" />
                <span className="art-line medium" />
                <span className="art-line short" />
                <span className="art-document-footer">
                  <LockKeyhole size={15} /> Browser storage
                </span>
              </div>
              <span className="art-chip chip-local">
                <Cpu size={22} /> On-device
              </span>
              <span className="art-chip chip-cloud">
                <Cloud size={22} /> Cloud
              </span>
            </div>
          </div>
        </section>
        <section className="marketing-container marketing-section" id="features">
          <h2>Your PDFs, close at hand</h2>
          <div className="feature-grid">
            {features.map(({ icon: Icon, title, text }) => (
              <article className="feature" key={title}>
                <span className="feature-icon">
                  <Icon size={22} />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
        <div className="hybrid-band" id="hybrid">
          <section className="marketing-container marketing-section">
            <h2>On-device and cloud AI</h2>
            <p className="section-description">
              Firebase AI Logic connects compatible Chrome devices and a cloud model. The workspace shows
              where each completed request ran.
            </p>
            <div className="hybrid-grid">
              <article className="feature">
                <Cpu size={24} />
                <h3>Gemini Nano on supported Chrome</h3>
                <p>Short, compatible tasks can run on your device when Chrome’s model is available.</p>
              </article>
              <article className="feature">
                <Cloud size={24} />
                <h3>Gemini in the cloud</h3>
                <p>Detailed tasks can run through Firebase AI Logic with your consent.</p>
              </article>
            </div>
          </section>
        </div>
        <section className="marketing-container marketing-section privacy-band" id="privacy">
          <div>
            <h2>You control your documents</h2>
            <p>Visit the Privacy Center to see where files are stored and clear them from your browser.</p>
          </div>
          <Link className="button button-primary" to="/app/privacy">
            Open Privacy Center
          </Link>
        </section>
      </main>
      <footer className="marketing-footer">
        <div className="marketing-container">
          <Brand />
          <span>Built for #BuildHybridAI</span>
        </div>
      </footer>
    </div>
  )
}
