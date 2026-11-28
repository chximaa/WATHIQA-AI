import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, InferenceSource } from 'firebase/ai'
import { getToken } from 'firebase/app-check'
import { firebase } from './firebase'
import { isCloudBlocked } from './cloudPrivacy'
import { promptNano } from './services/geminiNano'
import type { Availability } from './services/geminiNano'
import type { ExecutionSource } from './aiPrompt'

export type Preference = 'automatic' | 'local' | 'cloud'
const cloudModel = 'gemini-3.5-flash-lite'

interface RouteOptions {
  preference: Preference
  cloudOnly: boolean
  consent: boolean
  online: boolean
  signedIn: boolean
  cloudEnabled: boolean
  availability: Availability
}

export function chooseMode(options: RouteOptions): ExecutionSource {
  const cloudRequested = options.cloudOnly || options.preference === 'cloud'
  if (!cloudRequested && options.availability === 'available') return 'on_device'
  const canSend = options.consent && options.online && options.signedIn && options.cloudEnabled
  if (cloudRequested || (options.preference === 'automatic' && canSend)) {
    if (!options.online) throw new Error('Connect to the internet to use cloud AI.')
    if (!options.cloudEnabled) throw new Error('Cloud AI is blocked by browser privacy or project settings.')
    if (!options.signedIn) throw new Error('Sign in to use cloud AI.')
    if (!options.consent) throw new Error('Give consent before sending excerpts to cloud AI.')
    return 'in_cloud'
  }
  if (options.availability === 'downloadable' || options.availability === 'downloading') {
    throw new Error('Prepare the on-device model before running local AI.')
  }
  throw new Error(
    options.online
      ? 'The Chrome on-device model is unavailable. Cloud AI requires sign-in and consent.'
      : 'Install the Chrome model before running local AI offline.',
  )
}

export function checkCitations(response: string, pages: readonly number[]) {
  const allowed = new Set(pages)
  const cited = new Set<number>()
  let removed = false
  const text = response
    .replace(/\[p\.\s*(\d+)\]/gi, (citation: string, page: string) => {
      const number = Number(page)
      if (allowed.has(number)) {
        cited.add(number)
        return citation
      }
      removed = true
      return ''
    })
    .trim()
  return { text, evidence: [...cited].sort((a, b) => a - b), removed }
}

function cloudSession(uid?: string) {
  if (isCloudBlocked()) throw new Error('Cloud AI is blocked by browser privacy settings.')
  if (!firebase || !navigator.onLine || !uid || firebase.auth.currentUser?.uid !== uid) {
    throw new Error(
      'Cloud AI requires Firebase configuration, an active connection, and a signed-in session.',
    )
  }
  return firebase
}

async function promptCloud(prompt: string, uid: string | undefined, signal: AbortSignal) {
  const session = cloudSession(uid)
  try {
    await getToken(session.appCheck)
  } catch {
    signal.throwIfAborted()
    throw new Error(
      'App Check could not verify this browser. Check the project configuration and connection.',
    )
  }
  signal.throwIfAborted()
  cloudSession(uid)
  try {
    const ai = getAI(session.app, { backend: new GoogleAIBackend() })
    const model = getGenerativeModel(
      ai,
      {
        mode: InferenceMode.ONLY_IN_CLOUD,
        inCloudParams: { model: cloudModel, generationConfig: { maxOutputTokens: 2048 } },
      },
      { timeout: 45_000 },
    )
    const { response } = await model.generateContent(prompt, { signal })
    signal.throwIfAborted()
    if (response.inferenceSource !== InferenceSource.IN_CLOUD) {
      throw new Error('Cloud execution source could not be verified.')
    }
    return response.text()
  } catch {
    signal.throwIfAborted()
    throw new Error(
      'Firebase AI Logic could not complete or verify the request. Check service access, App Check, and quota.',
    )
  }
}

export async function generate(
  prompt: string,
  options: RouteOptions & { uid?: string },
  signal: AbortSignal,
  pages: readonly number[] = [],
) {
  signal.throwIfAborted()
  const source = chooseMode(options)
  const limit = source === 'on_device' ? 12_000 : 120_000
  if (!prompt.trim() || prompt.length > limit) {
    throw new Error('The analysis needs a shorter, non-empty excerpt.')
  }
  const response =
    source === 'on_device' ? await promptNano(prompt, signal) : await promptCloud(prompt, options.uid, signal)
  signal.throwIfAborted()
  if (typeof response !== 'string' || response.length > 48_000) {
    throw new Error('The AI response exceeded the display limit or was invalid.')
  }
  const citations = checkCitations(response, pages)
  if (!citations.text) throw new Error('The AI response was empty.')
  return {
    ...citations,
    source,
    model: source === 'on_device' ? 'Chrome Gemini Nano' : cloudModel,
    createdAt: Date.now(),
  }
}

export function aiError(error: unknown) {
  return error instanceof Error ? error.message : 'Unable to complete the AI request.'
}
