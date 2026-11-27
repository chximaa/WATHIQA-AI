import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InferenceMode } from 'firebase/ai'
import { checkLocalAvailability, chooseMode, downloadLocalModel, generate } from './hybridAI'

const sdk = vi.hoisted(() => ({
  getAI: vi.fn(),
  getModel: vi.fn(),
  generate: vi.fn(),
  initialize: vi.fn(),
  token: vi.fn(),
  auth: { currentUser: { uid: 'owner' } as { uid: string } | null },
}))

vi.mock('firebase/ai', async (original) => ({
  ...(await original<typeof import('firebase/ai')>()),
  getAI: sdk.getAI,
  getGenerativeModel: sdk.getModel,
}))
vi.mock('firebase/app-check', () => ({ getToken: sdk.token }))
vi.mock('./firebase', () => ({ firebase: { app: {}, appCheck: {}, auth: sdk.auth } }))

const base = {
  preference: 'automatic',
  availability: 'available',
  cloudOnly: false,
  online: true,
  signedIn: true,
  consent: false,
  cloudEnabled: true,
  uid: 'owner',
} as const

beforeEach(() => {
  vi.resetAllMocks()
  sdk.auth.currentUser = { uid: 'owner' }
  sdk.getModel.mockReturnValue({ generateContent: sdk.generate, initializeDeviceModel: sdk.initialize })
  sdk.token.mockResolvedValue({ token: 'unit-test-only' })
  vi.stubGlobal('navigator', { onLine: true })
})
afterEach(() => vi.unstubAllGlobals())

describe('Firebase AI boundary (mocked SDK)', () => {
  it('reads actual browser availability and handles unsupported APIs', async () => {
    vi.stubGlobal('LanguageModel', { availability: vi.fn().mockResolvedValue('available') })
    await expect(checkLocalAvailability()).resolves.toBe('available')
    vi.stubGlobal('LanguageModel', undefined)
    await expect(checkLocalAvailability()).resolves.toBe('unavailable')
  })

  it('requests model initialization through the on-device Firebase SDK adapter', async () => {
    const update = vi.fn()
    await downloadLocalModel(update)
    expect(sdk.getModel.mock.calls[0][1].mode).toBe(InferenceMode.ONLY_ON_DEVICE)
    expect(sdk.initialize).toHaveBeenCalledWith(update)
  })

  it('uses ONLY_ON_DEVICE with no consent even when online', async () => {
    sdk.generate.mockResolvedValue({ response: { text: () => 'Mock result', inferenceSource: 'on_device' } })
    const outcome = await generate('prompt', base, new AbortController().signal)
    expect(outcome.source).toBe('on_device')
    expect(sdk.getModel.mock.calls[0][1].mode).toBe(InferenceMode.ONLY_ON_DEVICE)
    expect(sdk.token).not.toHaveBeenCalled()
    expect(() => chooseMode({ ...base, availability: 'unavailable' })).toThrow('unavailable')
  })

  it('uses SDK hybrid fallback only with consent and reports the observed cloud source', async () => {
    sdk.generate.mockResolvedValue({
      response: { text: () => 'Mock cloud result', inferenceSource: 'in_cloud' },
    })
    const outcome = await generate(
      'prompt',
      { ...base, consent: true, availability: 'unavailable' },
      new AbortController().signal,
    )
    expect(outcome.source).toBe('in_cloud')
    expect(sdk.getModel.mock.calls[0][1]).toMatchObject({
      mode: InferenceMode.PREFER_ON_DEVICE,
      inCloudParams: { model: 'gemini-3.5-flash-lite' },
    })
    expect(sdk.token).toHaveBeenCalledOnce()
  })

  it('supports explicit cloud mode and stops when App Check fails', async () => {
    expect(chooseMode({ ...base, consent: true, preference: 'cloud' })).toBe(InferenceMode.ONLY_IN_CLOUD)
    expect(() => chooseMode({ ...base, preference: 'cloud' })).toThrow('consent')
    sdk.token.mockRejectedValue(new Error('No token'))
    await expect(
      generate('prompt', { ...base, preference: 'cloud', consent: true }, new AbortController().signal),
    ).rejects.toThrow('App Check')
    expect(sdk.generate).not.toHaveBeenCalled()
  })

  it('falls back to the installed local model when the connection or cloud permission is missing', () => {
    expect(chooseMode({ ...base, consent: true, online: false })).toBe(InferenceMode.ONLY_ON_DEVICE)
    expect(chooseMode({ ...base, consent: true, cloudEnabled: false })).toBe(InferenceMode.ONLY_ON_DEVICE)
    expect(chooseMode({ ...base, consent: true, signedIn: false })).toBe(InferenceMode.ONLY_ON_DEVICE)
    expect(() => chooseMode({ ...base, consent: true, online: false, availability: 'downloadable' })).toThrow(
      'offline',
    )
    expect(() => chooseMode({ ...base, consent: true, online: false, preference: 'cloud' })).toThrow(
      'internet',
    )
  })

  it('rejects stale authorization, missing sources, cancellation and model errors', async () => {
    sdk.auth.currentUser = { uid: 'another-user' }
    await expect(
      generate('prompt', { ...base, consent: true }, new AbortController().signal),
    ).rejects.toThrow('session')
    expect(sdk.generate).not.toHaveBeenCalled()
    const aborted = new AbortController()
    aborted.abort()
    await expect(generate('prompt', base, aborted.signal)).rejects.toMatchObject({ name: 'AbortError' })

    sdk.generate.mockResolvedValueOnce({ response: { text: () => 'Mock result' } })
    await expect(generate('prompt', base, new AbortController().signal)).rejects.toThrow('execution source')
    sdk.generate.mockRejectedValueOnce(new Error('Model failed'))
    await expect(generate('prompt', base, new AbortController().signal)).rejects.toThrow('Model failed')
  })
})
