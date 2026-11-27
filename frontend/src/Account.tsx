import { useState } from 'react'
import type { FormEvent } from 'react'
import { FirebaseError } from 'firebase/app'
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth'
import { Button } from './components/ui/button'
import { firebase, firebaseConfigured, firebasePartial } from './firebase'
import type { useAccount } from './useAccount'

function accountMessage(error: unknown) {
  if (!(error instanceof FirebaseError)) return 'The account request failed. Try again.'
  switch (error.code) {
    case 'auth/invalid-credential':
      return 'Check your email and password.'
    case 'auth/email-already-in-use':
      return 'An account already uses this email.'
    case 'auth/weak-password':
      return 'Choose a password that meets the project’s password policy.'
    case 'auth/popup-closed-by-user':
      return 'Google sign-in was cancelled.'
    case 'auth/popup-blocked':
      return 'Allow popups for this site to use Google sign-in.'
    case 'auth/network-request-failed':
      return 'Connect to the internet to use Firebase Authentication.'
    case 'auth/unauthorized-domain':
      return 'This site needs to be added to Firebase Authentication’s authorized domains.'
    case 'auth/operation-not-allowed':
      return 'This sign-in provider needs to be enabled in Firebase.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Try again later.'
    default:
      return 'Firebase could not complete the request. Check sign-in and App Check configuration.'
  }
}

export function Account({ account }: { account: ReturnType<typeof useAccount> }) {
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const auth = firebase?.auth
  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (cause) {
      setError(accountMessage(cause))
    } finally {
      setBusy(false)
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!auth) return
    const data = new FormData(event.currentTarget)
    const email = String(data.get('email')).trim()
    const password = String(data.get('password'))
    void run(() =>
      creating
        ? createUserWithEmailAndPassword(auth, email, password)
        : signInWithEmailAndPassword(auth, email, password),
    )
  }
  return (
    <section className="panel detail-panel">
      <h2>Firebase account</h2>
      {!auth && (
        <p>
          {firebaseConfigured || firebasePartial
            ? 'Review the Firebase and App Check configuration.'
            : 'Firebase is awaiting configuration. You can use your browser library as a guest.'}
        </p>
      )}
      {auth && account.loading && <p role="status">Checking sign-in…</p>}
      {auth && account.user && (
        <div>
          <p>Signed in as {account.user.email ?? account.user.uid}.</p>
          <Button variant="secondary" disabled={busy} onClick={() => void run(() => signOut(auth))}>
            Sign out
          </Button>
        </div>
      )}
      {auth && !account.loading && !account.user && (
        <form className="account-form" onSubmit={submit}>
          <label className="field">
            Email
            <input type="email" name="email" autoComplete="email" required />
          </label>
          <label className="field">
            Password
            <input
              type="password"
              name="password"
              minLength={6}
              autoComplete={creating ? 'new-password' : 'current-password'}
              required
            />
          </label>
          <div className="inline-actions">
            <Button type="submit" disabled={busy}>
              {creating ? 'Create account' : 'Sign in'}
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setCreating(!creating)
                setError('')
              }}
            >
              {creating ? 'Return to sign in' : 'Register with email'}
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void run(() => signInWithPopup(auth, new GoogleAuthProvider()))}
            >
              Continue with Google
            </Button>
          </div>
        </form>
      )}
      {(error || account.error) && (
        <p role="alert" className="error-message">
          {error || account.error}
        </p>
      )}
    </section>
  )
}
