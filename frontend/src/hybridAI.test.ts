import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InferenceMode } from 'firebase/ai'
import { chooseMode, generate } from './hybridAI'

const sdk = vi.hoisted(() => ({
  getAI: vi.fn(),
  getModel: vi.fn(),
  generate: vi.fn(),
  token: vi.fn(),
  local: vi.fn(),
  auth: { currentUser: { uid: 'owner' } as { uid: string } | null },
}))

vi.mock('firebase/ai', async (original) => ({
  ...(await original<typeof import('firebase/ai')>()),
  getAI: sdk.getAI,
  getGenerativeModel: sdk.getModel,
}))
vi.mock('firebase/app-check', () => ({ getToken: sdk.token }))
vi.mock('./firebase', () => ({ firebase: { app: {}, appCheck: {}, auth: sdk.auth } }))
vi.mock('./services/geminiNano', () => ({ promptNano: sdk.local }))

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
  vi.stubGlobal('navigator', { onLine: true })
  const settings = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => settings.get(key),
    setItem: (key: string, value: string) => settings.set(key, value),
  })
  sdk.auth.currentUser = { uid: 'owner' }
  sdk.getModel.mockReturnValue({ generateContent: sdk.generate })
  sdk.token.mockResolvedValue({ token: 'unit-test-only' })
  sdk.local.mockResolvedValue('Local answer [p. 2]. Bad reference [p. 99].')
  sdk.generate.mockResolvedValue({
    response: { text: () => 'Cloud answer [p. 2].', inferenceSource: 'in_cloud' },
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('AI routing and privacy boundaries (mocked engines)', () => {
  it('runs an installed local model in guest mode offline and keeps only supplied page citations', async () => {
    const outcome = await generate(
      'prompt',
      { ...base, uid: undefined, signedIn: false, online: false },
      new AbortController().signal,
      [2],
    )
    expect(outcome).toMatchObject({
      source: 'on_device',
      evidence: [2],
      removed: true,
      model: 'Chrome Gemini Nano',
    })
    expect(outcome.text).not.toContain('[p. 99]')
    expect(sdk.getAI).not.toHaveBeenCalled()
    expect(sdk.token).not.toHaveBeenCalled()
  })

  it('keeps compatible requests local even when cloud was approved and never retries a local model failure in the cloud', async () => {
    sdk.local.mockRejectedValue(new Error('Local model failed'))
    await expect(
      generate('prompt', { ...base, consent: true }, new AbortController().signal),
    ).rejects.toThrow('Local model failed')
    expect(sdk.getAI).not.toHaveBeenCalled()
  })

  it('uses verified cloud only when explicitly requested or preauthorized with no available local model', async () => {
    const outcome = await generate(
      'prompt',
      { ...base, consent: true, availability: 'unavailable' },
      new AbortController().signal,
      [2],
    )
    expect(outcome).toMatchObject({ source: 'in_cloud', evidence: [2], model: 'gemini-3.5-flash-lite' })
    expect(sdk.getModel.mock.calls[0][1].mode).toBe(InferenceMode.ONLY_IN_CLOUD)
    expect(sdk.local).not.toHaveBeenCalled()
    expect(chooseMode({ ...base, consent: true, preference: 'cloud' })).toBe('in_cloud')
  })

  it('rejects unknown execution source and unavailable paths', async () => {
    sdk.generate.mockResolvedValueOnce({
      response: { text: () => 'Unverified', inferenceSource: 'on_device' },
    })
    await expect(
      generate('prompt', { ...base, consent: true, preference: 'cloud' }, new AbortController().signal),
    ).rejects.toThrow('verify')
    expect(() => chooseMode({ ...base, preference: 'cloud' })).toThrow('consent')
    expect(() => chooseMode({ ...base, preference: 'cloud', online: false })).toThrow('internet')
    expect(() =>
      chooseMode({ ...base, consent: true, preference: 'local', availability: 'unavailable' }),
    ).toThrow('unavailable')
    expect(() => chooseMode({ ...base, availability: 'downloadable' })).toThrow('Prepare')
  })

  it('rejects failed attestation and a block added while attestation is pending', async () => {
    sdk.token.mockRejectedValueOnce(new Error('No token'))
    const options = { ...base, consent: true, preference: 'cloud' } as const
    await expect(generate('prompt', options, new AbortController().signal)).rejects.toThrow('App Check')
    sdk.token.mockImplementationOnce(async () => {
      localStorage.setItem('wathiqa-cloud-blocked', 'true')
      return { token: 'unit-test-only' }
    })
    await expect(generate('prompt', options, new AbortController().signal)).rejects.toThrow('browser privacy')
    expect(sdk.generate).not.toHaveBeenCalled()
  })

  it('rejects stale authorization, cancellation and empty or oversized prompts', async () => {
    sdk.auth.currentUser = { uid: 'another-user' }
    await expect(
      generate('prompt', { ...base, consent: true, preference: 'cloud' }, new AbortController().signal),
    ).rejects.toThrow('session')
    const controller = new AbortController()
    controller.abort()
    await expect(generate('prompt', base, controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
    await expect(generate('x'.repeat(12_001), base, new AbortController().signal)).rejects.toThrow('shorter')
    await expect(generate('', base, new AbortController().signal)).rejects.toThrow('non-empty')
    expect(sdk.generate).not.toHaveBeenCalled()
    expect(sdk.local).not.toHaveBeenCalled()
  })
})
