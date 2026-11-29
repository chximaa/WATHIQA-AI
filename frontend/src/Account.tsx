import { useState } from 'react'
import { signOut } from 'firebase/auth'
import { Button } from './components/ui/button'
import { firebase } from './firebase'
import { displayName } from './useAccount'
import type { useAccount } from './useAccount'

export function Account({ account }: { account: ReturnType<typeof useAccount> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const auth = firebase?.auth
  const { user } = account
  async function leave() {
    if (!auth) return
    setBusy(true)
    setError('')
    try {
      await signOut(auth)
    } catch {
      setError('Unable to log out. Try again.')
      setBusy(false)
    }
  }
  return (
    <section className="panel detail-panel">
      <h2>Account</h2>
      {user ? (
        <>
          <p>
            Signed in as <strong>{displayName(user)}</strong>
            {user.email ? ` (${user.email})` : ''}.
          </p>
          <Button variant="secondary" disabled={busy} onClick={() => void leave()}>
            Log out
          </Button>
        </>
      ) : (
        <p>You are not signed in.</p>
      )}
      {(error || account.error) && (
        <p role="alert" className="error-message">
          {error || account.error}
        </p>
      )}
    </section>
  )
}
