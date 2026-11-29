import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import type { User } from 'firebase/auth'
import { AuthContext } from './authContext'
import { firebase } from './firebase'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ loading: boolean; user: User | null; error: string; version: number }>(
    {
      loading: Boolean(firebase),
      user: null,
      error: '',
      version: 0,
    },
  )
  useEffect(() => {
    if (!firebase) return
    return onAuthStateChanged(
      firebase.auth,
      (user) => setState((previous) => ({ ...previous, loading: false, user, error: '' })),
      () =>
        setState((previous) => ({
          ...previous,
          loading: false,
          user: null,
          error: 'Unable to read your Firebase session.',
        })),
    )
  }, [])
  const refresh = useCallback(
    () => setState((previous) => ({ ...previous, version: previous.version + 1 })),
    [],
  )
  const value = useMemo(
    () => ({ loading: state.loading, user: state.user, error: state.error, refresh }),
    // `version` changes identity so consumers re-read the mutated Firebase user (display name).
    [state.loading, state.user, state.error, state.version, refresh],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
