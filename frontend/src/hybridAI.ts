import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, InferenceSource } from 'firebase/ai'
import type { LanguageModelCreateCoreOptions } from 'firebase/ai'
import { getToken } from 'firebase/app-check'
import { firebase } from './firebase'
import type { ExecutionSource } from './aiPrompt'

export type Availability = 'available' | 'downloadable' | 'downloading' | 'unavailable'
export type Preference = 'automatic' | 'cloud'
const cloudModel = 'gemini-3.5-flash-lite'

const textOnly: LanguageModelCreateCoreOptions = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
}

interface PromptApi {
  availability(options?: LanguageModelCreateCoreOptions): Promise<Availability>
}

export async function checkLocalAvailability(): Promise<Availability> {
  const languageModel = (globalThis as { LanguageModel?: PromptApi }).LanguageModel
  if (!languageModel) return 'unavailable'
  try {
    const status = await languageModel.availability(textOnly)
    return ['available', 'downloadable', 'downloading'].includes(status) ? status : 'unavailable'
  } catch {
    return 'unavailable'
  }
}

interface RouteOptions {
  preference: Preference
  cloudOnly: boolean
  consent: boolean
  online: boolean
  signedIn: boolean
  cloudEnabled: boolean
  availability: Availability
}

export function chooseMode(options: RouteOptions): InferenceMode {
  const cloudRequested = options.cloudOnly || options.preference === 'cloud'
  const canSend = options.consent && options.online && options.signedIn && options.cloudEnabled
  if (cloudRequested) {
    if (!options.online) throw new Error('Connect to the internet to use cloud AI.')
    if (!options.cloudEnabled)
      throw new Error('Cloud AI is blocked by your privacy setting or project configuration.')
    if (!options.signedIn) throw new Error('Sign in to use cloud AI.')
    if (!options.consent) throw new Error('Give consent before sending excerpts to cloud AI.')
    return InferenceMode.ONLY_IN_CLOUD
  }
  if (canSend) return InferenceMode.PREFER_ON_DEVICE
  if (options.availability === 'available' || (options.online && options.availability !== 'unavailable')) {
    return InferenceMode.ONLY_ON_DEVICE
  }
  throw new Error(
    options.online
      ? 'The Chrome on-device model is unavailable. Cloud AI requires sign-in and consent.'
      : 'The model must be installed on this device before it can run offline.',
  )
}

function model(mode: InferenceMode, signal?: AbortSignal) {
  if (!firebase) throw new Error('Firebase AI Logic is awaiting configuration.')
  const ai = getAI(firebase.app, { backend: new GoogleAIBackend() })
  return getGenerativeModel(
    ai,
    {
      mode,
      onDeviceParams: { createOptions: { ...textOnly, signal } },
      inCloudParams: { model: cloudModel, generationConfig: { maxOutputTokens: 2048 } },
    },
    { timeout: 45_000 },
  )
}

export async function downloadLocalModel(progress: (value: number) => void) {
  await model(InferenceMode.ONLY_ON_DEVICE).initializeDeviceModel(progress)
}

export async function generate(
  prompt: string,
  options: RouteOptions & { uid?: string },
  signal: AbortSignal,
) {
  if (!firebase) throw new Error('Firebase AI Logic is awaiting configuration.')
  let mode = chooseMode(options)
  if (mode !== InferenceMode.ONLY_ON_DEVICE) {
    try {
      await getToken(firebase.appCheck)
    } catch {
      if (mode === InferenceMode.PREFER_ON_DEVICE && options.availability === 'available') {
        mode = InferenceMode.ONLY_ON_DEVICE
      } else {
        throw new Error(
          'App Check could not verify this browser. Check your connection and Firebase project configuration.',
        )
      }
    }
  }
  if (signal.aborted) throw signal.reason
  if (
    mode !== InferenceMode.ONLY_ON_DEVICE &&
    (!navigator.onLine || firebase.auth.currentUser?.uid !== options.uid || !options.uid)
  ) {
    throw new Error('Cloud AI requires an active connection and Firebase session.')
  }
  const { response } = await model(mode, signal).generateContent(prompt, { signal })
  if (signal.aborted) throw signal.reason
  const source: ExecutionSource | undefined = response.inferenceSource
  if (source !== InferenceSource.ON_DEVICE && source !== InferenceSource.IN_CLOUD) {
    throw new Error('The SDK did not report the execution source. Try again.')
  }
  if (source === InferenceSource.IN_CLOUD && mode === InferenceMode.ONLY_ON_DEVICE) {
    throw new Error('Firebase reported an unexpected execution mode.')
  }
  const text = response.text().trim()
  if (!text || text.length > 48_000)
    throw new Error('The AI response was empty or exceeded the display limit.')
  return { source, text }
}

export function aiError(error: unknown) {
  if (error instanceof Error && 'code' in error) {
    const code = String(error.code).split('/').at(-1)
    if (code === 'unsupported' || code === 'model-not-available' || code === 'no-valid-model') {
      return 'The selected model could not handle this request. Try a short passage or explicitly authorize cloud AI.'
    }
    if (code === 'fetch-error' || code === 'request-error') {
      return 'Firebase AI Logic could not complete the request. Check connectivity, App Check, project configuration, and quota.'
    }
    return 'The model could not complete this request. Try a smaller excerpt or check Firebase AI Logic configuration.'
  }
  return error instanceof Error ? error.message : 'Unable to complete the AI request.'
}
