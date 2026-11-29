import { Component, lazy, Suspense, useEffect } from 'react'
import type { ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router'
import { AuthPage } from './AuthPage'
import { AuthProvider } from './AuthProvider'
import { useAccount } from './useAccount'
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

function RequireAuth({ children }: { children: ReactNode }) {
  const { loading, user } = useAccount()
  const location = useLocation()
  if (loading)
    return (
      <main className="fatal-error" role="status">
        Checking your session…
      </main>
    )
  if (!user)
    return <Navigate to="/auth?mode=login" replace state={{ from: location.pathname + location.search }} />
  return children
}

function Routing() {
  const { theme, setTheme } = useTheme()
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
    if (!pathname.startsWith('/app') && pathname !== '/auth')
      document.title = 'WATHIQA AI — Document workspace'
  }, [pathname])

  return (
    <Routes>
      <Route index element={<Landing />} />
      <Route path="/auth" element={<AuthPage />} />
      <Route
        path="/app/*"
        element={
          <RequireAuth>
            <Suspense
              fallback={
                <main className="fatal-error" role="status">
                  Opening workspace…
                </main>
              }
            >
              <Workspace theme={theme} toggleTheme={() => setTheme(theme === 'light' ? 'dark' : 'light')} />
            </Suspense>
          </RequireAuth>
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

export function App() {
  return (
    <AuthProvider>
      <Routing />
    </AuthProvider>
  )
}
