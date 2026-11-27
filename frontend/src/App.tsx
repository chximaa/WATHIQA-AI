import { Component, lazy, Suspense, useEffect } from 'react'
import type { ReactNode } from 'react'
import { Link, Route, Routes, useLocation } from 'react-router'
import { Landing } from './Landing'
import { useTheme } from './useWorkspace'
const Workspace = lazy(() => import('./Workspace').then((module) => ({ default: module.Workspace })))

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? (
      <main className="fatal-error">
        <h1>Something went wrong</h1>
        <p>Reload the page to reopen the workspace.</p>
        <button className="button button-primary" onClick={() => window.location.reload()}>
          Reload page
        </button>
      </main>
    ) : (
      this.props.children
    )
  }
}

export function App() {
  const { theme, setTheme } = useTheme()
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
    if (!pathname.startsWith('/app')) document.title = 'WATHIQA AI — Document workspace'
  }, [pathname])

  return (
    <Routes>
      <Route index element={<Landing />} />
      <Route
        path="/app/*"
        element={
          <Suspense
            fallback={
              <main className="fatal-error" role="status">
                Opening workspace…
              </main>
            }
          >
            <Workspace theme={theme} toggleTheme={() => setTheme(theme === 'light' ? 'dark' : 'light')} />
          </Suspense>
        }
      />
      <Route
        path="*"
        element={
          <main className="fatal-error">
            <h1>Page unavailable</h1>
            <Link className="button button-primary" to="/">
              Go home
            </Link>
          </main>
        }
      />
    </Routes>
  )
}
