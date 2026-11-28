import { getApps, initializeApp } from 'firebase/app'
import type { FirebaseApp } from 'firebase/app'
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import { getAuth } from 'firebase/auth'

const options = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim(),
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim(),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim(),
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim(),
}
const siteKey = import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY?.trim()

export const firebaseConfigured = Boolean(
  options.apiKey &&
  options.authDomain &&
  /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(options.authDomain) &&
  options.projectId &&
  /^[a-z0-9][a-z0-9-]+$/.test(options.projectId) &&
  options.appId &&
  /^1:\d+:web:[\da-f]+$/i.test(options.appId) &&
  siteKey,
)
export const firebasePartial = [...Object.values(options), siteKey].some(Boolean) && !firebaseConfigured

function createFirebase() {
  if (!firebaseConfigured || !siteKey) return null
  try {
    const name = 'wathiqa'
    const existing = getApps().find((item) => item.name === name)
    const app = existing ?? initializeApp(options, name)
    if (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_APP_CHECK_DEBUG === 'true') {
      Object.assign(globalThis, { FIREBASE_APPCHECK_DEBUG_TOKEN: true })
    }
    const appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled: false,
    })
    return { app, appCheck, auth: getAuth(app) }
  } catch {
    return null
  }
}

export const firebase = createFirebase()

export async function cloudFeatureEnabled(app: FirebaseApp): Promise<boolean> {
  const { ensureInitialized, fetchAndActivate, getValue, getRemoteConfig, isSupported } =
    await import('firebase/remote-config')
  if (!(await isSupported())) return false
  const config = getRemoteConfig(app)
  config.defaultConfig = { cloud_ai_enabled: true }
  config.settings.fetchTimeoutMillis = 4_000
  await ensureInitialized(config)
  try {
    await fetchAndActivate(config)
  } catch {
    // Activated configuration and local defaults remain available offline.
  }
  return getValue(config, 'cloud_ai_enabled').asString() === 'true'
}
