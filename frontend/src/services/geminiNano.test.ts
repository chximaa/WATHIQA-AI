import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { checkLocalAvailability, downloadLocalModel, promptNano } from './geminiNano'

const session = {
  destroy: vi.fn(),
  prompt: vi.fn(),
  measureContextUsage: vi.fn(),
  contextWindow: 100,
  contextUsage: 10,
}
const monitor = new EventTarget()
const api = {
  availability: vi.fn(),
  create: vi.fn(async (options: { monitor?: (target: EventTarget) => void }) => {
    options.monitor?.(monitor)
    return session
  }),
}

beforeEach(() => {
  vi.clearAllMocks()
  session.prompt.mockResolvedValue('Result')
  session.measureContextUsage.mockResolvedValue(25)
  vi.stubGlobal('navigator', { userActivation: { isActive: true } })
  vi.stubGlobal('LanguageModel', api)
})
afterEach(() => vi.unstubAllGlobals())

it('recognizes documented statuses and safely handles absent or failing APIs', async () => {
  for (const state of ['available', 'downloadable', 'downloading', 'unavailable']) {
    api.availability.mockResolvedValueOnce(state)
    await expect(checkLocalAvailability()).resolves.toBe(state)
  }
  api.availability.mockRejectedValueOnce(new Error('access denied'))
  await expect(checkLocalAvailability()).resolves.toBe('unavailable')
  vi.stubGlobal('LanguageModel', undefined)
  await expect(checkLocalAvailability()).resolves.toBe('unavailable')
})

it('handles model download progress and destroys the preparation session', async () => {
  const progress = vi.fn()
  const result = downloadLocalModel('downloadable', progress, new AbortController().signal)
  monitor.dispatchEvent(Object.assign(new Event('downloadprogress'), { loaded: 0.42 }))
  await result
  expect(progress).toHaveBeenCalledWith(0.42)
  expect(session.destroy).toHaveBeenCalledOnce()
  await expect(downloadLocalModel('unavailable', progress, new AbortController().signal)).rejects.toThrow(
    'current state',
  )
  expect(api.create).toHaveBeenCalledOnce()
})

it('uses matching options, checks context, forwards cancellation and releases the session', async () => {
  api.availability.mockResolvedValueOnce('available')
  await checkLocalAvailability()
  const { signal } = new AbortController()
  await expect(promptNano('Document excerpt', signal)).resolves.toBe('Result')
  expect(api.create.mock.calls[0][0]).toMatchObject({ ...api.availability.mock.calls[0][0], signal })
  expect(session.prompt).toHaveBeenCalledWith('Document excerpt', { signal })
  expect(session.destroy).toHaveBeenCalledOnce()
})

it('cleans up after oversized input, generation errors and cancellation', async () => {
  session.measureContextUsage.mockResolvedValueOnce(91)
  await expect(promptNano('Oversized', new AbortController().signal)).rejects.toThrow('context window')
  expect(session.prompt).not.toHaveBeenCalled()
  session.prompt.mockRejectedValueOnce(new Error('Private prompt text'))
  await expect(promptNano('Failure', new AbortController().signal)).rejects.toThrow('Chrome could not run')
  const controller = new AbortController()
  session.prompt.mockImplementationOnce(async () => {
    controller.abort()
    return 'Ignored'
  })
  await expect(promptNano('Cancelled', controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
  expect(session.destroy).toHaveBeenCalledTimes(3)
})
