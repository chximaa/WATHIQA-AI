export type Availability = 'available' | 'downloadable' | 'downloading' | 'unavailable'

interface TextOptions {
  expectedInputs: { type: 'text'; languages: string[] }[]
  expectedOutputs: { type: 'text'; languages: string[] }[]
}

interface Session {
  prompt(input: string, options: { signal: AbortSignal }): Promise<string>
  measureContextUsage?(input: string): Promise<number>
  contextWindow?: number
  contextUsage?: number
  destroy(): void
}

interface PromptApi {
  availability(options: TextOptions): Promise<string>
  create(
    options: TextOptions & {
      signal: AbortSignal
      monitor?(monitor: EventTarget): void
    },
  ): Promise<Session>
}

const textOptions: TextOptions = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
}

function languageModel(): PromptApi | undefined {
  const api = (globalThis as { LanguageModel?: PromptApi }).LanguageModel
  return typeof api?.availability === 'function' && typeof api.create === 'function' ? api : undefined
}

export async function checkLocalAvailability(): Promise<Availability> {
  try {
    const state = await languageModel()?.availability(textOptions)
    return state === 'available' || state === 'downloadable' || state === 'downloading'
      ? state
      : 'unavailable'
  } catch {
    return 'unavailable'
  }
}

function localError(cause: unknown): Error {
  if (cause instanceof DOMException) {
    if (cause.name === 'NotAllowedError')
      return new Error('Click Prepare on-device model in a supported Chrome tab to start the download.')
    if (cause.name === 'QuotaExceededError')
      return new Error('The text exceeds the on-device context window. Try a shorter passage.')
  }
  return new Error('Chrome could not run the on-device model. Check its availability and try again.')
}

export async function downloadLocalModel(
  availability: Availability | undefined,
  progress: (value: number) => void,
  signal: AbortSignal,
) {
  const api = languageModel()
  if (!api || (availability !== 'downloadable' && availability !== 'downloading')) {
    throw new Error('The Chrome model cannot be prepared in its current state.')
  }
  if (navigator.userActivation && !navigator.userActivation.isActive) {
    throw new Error('Click Prepare on-device model to start the Chrome download.')
  }
  signal.throwIfAborted()
  let session: Session | undefined
  try {
    // Use the observed state so create() runs directly in the activating click.
    session = await api.create({
      ...textOptions,
      signal,
      monitor(monitor) {
        monitor.addEventListener('downloadprogress', (event) => {
          const loaded = (event as ProgressEvent).loaded
          if (!signal.aborted && Number.isFinite(loaded)) progress(Math.max(0, Math.min(1, loaded)))
        })
      },
    })
    signal.throwIfAborted()
  } catch (cause) {
    signal.throwIfAborted()
    throw localError(cause)
  } finally {
    session?.destroy()
  }
}

export async function promptNano(input: string, signal: AbortSignal) {
  const api = languageModel()
  if (!api) throw new Error('The Chrome Prompt API is unavailable.')
  signal.throwIfAborted()
  let session: Session | undefined
  try {
    session = await api.create({ ...textOptions, signal })
    signal.throwIfAborted()
    const available = (session.contextWindow ?? Infinity) - (session.contextUsage ?? 0)
    if (
      session.measureContextUsage &&
      Number.isFinite(available) &&
      (await session.measureContextUsage(input)) >= available
    ) {
      throw new DOMException('Context budget exceeded.', 'QuotaExceededError')
    }
    signal.throwIfAborted()
    const text = await session.prompt(input, { signal })
    signal.throwIfAborted()
    return text
  } catch (cause) {
    signal.throwIfAborted()
    throw localError(cause)
  } finally {
    session?.destroy()
  }
}
