import { useEffect, useId, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { FirebaseError } from 'firebase/app'
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth'
import { ArrowLeft, Eye, EyeOff, LoaderCircle, LockKeyhole, ShieldCheck } from 'lucide-react'
import { Brand } from './components/Brand'
import { Button } from './components/ui/button'
import { firebase, firebaseConfigured, firebasePartial } from './firebase'
import { useAccount } from './useAccount'

type Mode = 'login' | 'signup'
type Fields = 'name' | 'email' | 'password' | 'confirm'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function authMessage(error: unknown) {
  if (!(error instanceof FirebaseError)) return 'The request failed. Try again.'
  switch (error.code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Check your email and password.'
    case 'auth/invalid-email':
      return 'Enter a valid email address.'
    case 'auth/email-already-in-use':
      return 'An account already uses this email. Try logging in instead.'
    case 'auth/weak-password':
      return 'Choose a stronger password that meets the project’s password policy.'
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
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

export function validate(mode: Mode, values: Record<Fields, string>) {
  const errors: Partial<Record<Fields, string>> = {}
  if (mode === 'signup' && values.name.trim().length < 2) errors.name = 'Enter your name.'
  if (!emailPattern.test(values.email.trim())) errors.email = 'Enter a valid email address.'
  if (mode === 'signup') {
    if (values.password.length < 8) errors.password = 'Use at least 8 characters.'
    if (values.confirm !== values.password) errors.confirm = 'Passwords do not match.'
  } else if (!values.password) errors.password = 'Enter your password.'
  return errors
}

function Field({
  label,
  error,
  children,
}: {
  label: string
  error?: string
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => React.ReactNode
}) {
  const id = useId()
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      {children({
        id,
        'aria-invalid': Boolean(error),
        'aria-describedby': error ? `${id}-error` : undefined,
      })}
      {error && (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  )
}

export function AuthPage() {
  const account = useAccount()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const mode: Mode = params.get('mode') === 'signup' ? 'signup' : 'login'
  const [values, setValues] = useState<Record<Fields, string>>({
    name: '',
    email: '',
    password: '',
    confirm: '',
  })
  const [errors, setErrors] = useState<Partial<Record<Fields, string>>>({})
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const auth = firebase?.auth
  const from = (location.state as { from?: string } | null)?.from
  const destination = from && from.startsWith('/app') ? from : '/app'

  useEffect(() => {
    document.title = `${mode === 'login' ? 'Log in' : 'Sign up'} — WATHIQA AI`
  }, [mode])

  if (account.user && !busy) return <Navigate to={destination} replace />

  function switchMode(next: Mode) {
    setParams({ mode: next }, { replace: true, state: location.state })
    setErrors({})
    setFormError('')
    setNotice('')
  }
  function set(field: Fields, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }))
    if (errors[field]) setErrors((previous) => ({ ...previous, [field]: undefined }))
  }
  async function run(action: () => Promise<void>) {
    setBusy(true)
    setFormError('')
    setNotice('')
    try {
      await action()
      navigate(destination, { replace: true })
    } catch (cause) {
      setFormError(authMessage(cause))
      setBusy(false)
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!auth || busy) return
    const found = validate(mode, values)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    const email = values.email.trim()
    void run(async () => {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, email, values.password)
        return
      }
      const { user } = await createUserWithEmailAndPassword(auth, email, values.password)
      try {
        await updateProfile(user, { displayName: values.name.trim() })
      } finally {
        account.refresh()
      }
    })
  }
  async function reset() {
    if (!auth) return
    if (!emailPattern.test(values.email.trim())) {
      setErrors({ email: 'Enter your email above, then request a reset link.' })
      return
    }
    setBusy(true)
    setFormError('')
    try {
      await sendPasswordResetEmail(auth, values.email.trim())
    } catch (cause) {
      // Never reveal whether an address has an account.
      if (!(cause instanceof FirebaseError) || cause.code !== 'auth/user-not-found') {
        setFormError(authMessage(cause))
        setBusy(false)
        return
      }
    }
    setNotice('If an account exists for this email, a reset link is on its way.')
    setBusy(false)
  }

  const signup = mode === 'signup'
  const unavailable = !auth
  return (
    <div className="auth-page">
      <aside className="auth-aside">
        <Brand />
        <div>
          <p className="eyebrow">PRIVATE DOCUMENT WORKSPACE</p>
          <h1>
            Your documents,
            <br />
            <em>quietly organised.</em>
          </h1>
          <p>Each account keeps its own library, so what you add stays yours.</p>
        </div>
        <p className="auth-aside-note">
          <LockKeyhole size={15} /> PDFs stay on this device and are separated per account.
        </p>
      </aside>
      <main className="auth-main" id="main">
        <div className="auth-card">
          <Link className="auth-back" to="/">
            <ArrowLeft size={16} /> Back to home
          </Link>
          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            {(['login', 'signup'] as const).map((item) => (
              <button
                key={item}
                role="tab"
                type="button"
                id={`tab-${item}`}
                aria-selected={mode === item}
                aria-controls="auth-panel"
                className={mode === item ? 'active' : ''}
                onClick={() => switchMode(item)}
              >
                {item === 'login' ? 'Log in' : 'Sign up'}
              </button>
            ))}
          </div>
          <div id="auth-panel" role="tabpanel" aria-labelledby={`tab-${mode}`}>
            <h2>{signup ? 'Create your account' : 'Welcome back'}</h2>
            <p className="auth-lead">
              {signup ? 'Start your private document library.' : 'Log in to open your personal dashboard.'}
            </p>
            {unavailable && (
              <p role="alert" className="auth-alert">
                {firebaseConfigured || firebasePartial
                  ? 'Review the Firebase and App Check configuration.'
                  : 'Authentication is not configured yet. Add your Firebase settings to .env.local.'}
              </p>
            )}
            <form className="auth-form" onSubmit={submit} noValidate>
              {signup && (
                <Field label="Full name" error={errors.name}>
                  {(props) => (
                    <input
                      {...props}
                      type="text"
                      autoComplete="name"
                      value={values.name}
                      onChange={(event) => set('name', event.target.value)}
                      disabled={busy || unavailable}
                    />
                  )}
                </Field>
              )}
              <Field label="Email" error={errors.email}>
                {(props) => (
                  <input
                    {...props}
                    type="email"
                    autoComplete="email"
                    value={values.email}
                    onChange={(event) => set('email', event.target.value)}
                    disabled={busy || unavailable}
                  />
                )}
              </Field>
              <Field label="Password" error={errors.password}>
                {(props) => (
                  <span className="password-wrap">
                    <input
                      {...props}
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={signup ? 'new-password' : 'current-password'}
                      value={values.password}
                      onChange={(event) => set('password', event.target.value)}
                      disabled={busy || unavailable}
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </span>
                )}
              </Field>
              {signup && (
                <Field label="Confirm password" error={errors.confirm}>
                  {(props) => (
                    <input
                      {...props}
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={values.confirm}
                      onChange={(event) => set('confirm', event.target.value)}
                      disabled={busy || unavailable}
                    />
                  )}
                </Field>
              )}
              {!signup && (
                <button
                  type="button"
                  className="auth-link"
                  onClick={() => void reset()}
                  disabled={busy || unavailable}
                >
                  Forgot your password?
                </button>
              )}
              {formError && (
                <p role="alert" className="auth-alert">
                  {formError}
                </p>
              )}
              {notice && (
                <p role="status" className="auth-notice">
                  {notice}
                </p>
              )}
              <Button type="submit" className="auth-submit" disabled={busy || unavailable}>
                {busy ? (
                  <>
                    <LoaderCircle className="spin" size={17} /> {signup ? 'Creating account…' : 'Logging in…'}
                  </>
                ) : signup ? (
                  'Create account'
                ) : (
                  'Log in'
                )}
              </Button>
            </form>
            <div className="auth-divider">
              <span>or</span>
            </div>
            <Button
              variant="secondary"
              className="auth-google"
              disabled={busy || unavailable}
              onClick={() =>
                auth && void run(async () => void (await signInWithPopup(auth, new GoogleAuthProvider())))
              }
            >
              Continue with Google
            </Button>
            <p className="auth-switch">
              {signup ? 'Already have an account?' : 'New to WATHIQA AI?'}{' '}
              <button
                type="button"
                className="auth-link"
                onClick={() => switchMode(signup ? 'login' : 'signup')}
              >
                {signup ? 'Log in' : 'Create an account'}
              </button>
            </p>
          </div>
          <p className="auth-footnote">
            <ShieldCheck size={14} /> Secured by Firebase Authentication.
          </p>
        </div>
      </main>
    </div>
  )
}
