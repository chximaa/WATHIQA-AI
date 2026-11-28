import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { FirebaseApp } from 'firebase/app'

const stub = vi.hoisted(() => ({
  auth: vi.fn(),
  app: vi.fn(),
  appCheck: vi.fn(),
  isSupported: vi.fn(),
  ensureInitialized: vi.fn(),
  fetchAndActivate: vi.fn(),
  getValue: vi.fn(),
  config: { settings: {} },
}))

vi.mock('firebase/app', () => ({
  getApps: () => [],
  initializeApp: stub.app,
}))
vi.mock('firebase/app-check', () => ({
  initializeAppCheck: stub.appCheck,
  ReCaptchaEnterpriseProvider: class {},
}))
vi.mock('firebase/auth', () => ({ getAuth: stub.auth }))
vi.mock('firebase/remote-config', () => ({
  isSupported: stub.isSupported,
  ensureInitialized: stub.ensureInitialized,
  fetchAndActivate: stub.fetchAndActivate,
  getRemoteConfig: () => stub.config,
  getValue: stub.getValue,
}))

beforeEach(() => {
  vi.resetModules()
  vi.resetAllMocks()
  stub.isSupported.mockResolvedValue(true)
  stub.app.mockReturnValue({})
  stub.appCheck.mockReturnValue({})
  stub.auth.mockReturnValue({})
  for (const name of ['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'APP_ID', 'APP_CHECK_SITE_KEY']) {
    vi.stubEnv(`VITE_FIREBASE_${name}`, '')
  }
})
afterEach(() => vi.unstubAllEnvs())

it('keeps guest mode available with absent or malformed Firebase configuration', async () => {
  const empty = await import('./firebase')
  expect(empty.firebase).toBeNull()
  expect(empty.firebasePartial).toBe(false)
  vi.resetModules()
  vi.stubEnv('VITE_FIREBASE_API_KEY', 'web-key')
  vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'https://example.firebaseapp.com/')
  const partial = await import('./firebase')
  expect(partial.firebase).toBeNull()
  expect(partial.firebasePartial).toBe(true)
  expect(stub.app).not.toHaveBeenCalled()
})

it('initializes App Check before Auth when the project is configured', async () => {
  vi.stubEnv('VITE_FIREBASE_API_KEY', 'public-web-key')
  vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'example.firebaseapp.com')
  vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'example-project')
  vi.stubEnv('VITE_FIREBASE_APP_ID', '1:123:web:abcd')
  vi.stubEnv('VITE_FIREBASE_APP_CHECK_SITE_KEY', 'enterprise-site-key')
  expect((await import('./firebase')).firebase).not.toBeNull()
  expect(stub.appCheck.mock.invocationCallOrder[0]).toBeLessThan(stub.auth.mock.invocationCallOrder[0])
})

it('preserves an activated disable flag on fetch failure and rejects invalid or unsupported settings', async () => {
  const { cloudFeatureEnabled } = await import('./firebase')
  const app = {} as FirebaseApp
  stub.fetchAndActivate.mockRejectedValue(new Error('Offline'))
  stub.getValue.mockReturnValue({ asString: () => 'false' })
  await expect(cloudFeatureEnabled(app)).resolves.toBe(false)
  stub.getValue.mockReturnValue({ asString: () => 'yes' })
  await expect(cloudFeatureEnabled(app)).resolves.toBe(false)
  stub.getValue.mockReturnValue({ asString: () => 'true' })
  await expect(cloudFeatureEnabled(app)).resolves.toBe(true)
  stub.isSupported.mockResolvedValue(false)
  await expect(cloudFeatureEnabled(app)).resolves.toBe(false)
})
