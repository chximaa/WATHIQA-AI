import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { deleteApp, initializeApp } from 'firebase/app'
import { GenerativeModel, getAI, getGenerativeModel, GoogleAIBackend, InferenceMode } from 'firebase/ai'
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore'

const projectId = 'demo-wathiqa'

test('Firestore rules allow only owner access and strictly shaped analysis metadata', async () => {
  const environment = await initializeTestEnvironment({
    projectId,
    firestore: {
      host: '127.0.0.1', port: 8395,
      rules: await readFile(new URL('../../firestore.rules', import.meta.url), 'utf8'),
    },
  })
  try {
    const owner = environment.authenticatedContext('document-owner').firestore()
    const outsider = environment.authenticatedContext('another-user').firestore()
    const guest = environment.unauthenticatedContext().firestore()
    const root = 'users/document-owner/analysis_history'
    const record = `${root}/${randomUUID()}`
    const payload = { task: 'summary', source: 'on_device', createdAt: serverTimestamp() }

    await assertSucceeds(setDoc(doc(owner, record), payload))
    assert.ok((await assertSucceeds(getDoc(doc(owner, record)))).exists())
    await assertSucceeds(getDocs(collection(owner, root)))
    await assertFails(getDoc(doc(outsider, record)))
    await assertFails(getDocs(collection(outsider, root)))
    await assertFails(getDoc(doc(guest, record)))
    await assertFails(deleteDoc(doc(outsider, record)))
    await assertFails(setDoc(doc(outsider, `${root}/${randomUUID()}`), payload))
    await assertFails(setDoc(doc(owner, `${root}/${randomUUID()}`), { ...payload, text: 'Sensitive content' }))
    await assertFails(setDoc(doc(owner, record), { ...payload, task: 'question' }))
    await assertFails(setDoc(doc(owner, `${root}/confidential-filename`), payload))
    await assertSucceeds(deleteDoc(doc(owner, record)))
  } finally {
    await environment.cleanup()
  }
})

test('Firebase Auth SDK registers, signs out and restores the correct identity on the emulator', async () => {
  const app = initializeApp({ apiKey: 'emulator-only', projectId }, 'wathiqa-emulator')
  try {
    const auth = getAuth(app)
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    const email = `wathiqa-${randomUUID()}@example.test`
    const password = `emulator-${randomUUID()}`
    const { user } = await createUserWithEmailAndPassword(auth, email, password)
    assert.equal(auth.currentUser?.uid, user.uid)
    await signOut(auth)
    assert.equal(auth.currentUser, null)
    await assert.rejects(signInWithEmailAndPassword(auth, email, password + 'wrong'))
    const recovered = await signInWithEmailAndPassword(auth, email, password)
    assert.equal(recovered.user.uid, user.uid)
  } finally {
    await deleteApp(app)
  }
})

test('Real Firebase SDK constructs the cloud-only model without making an inference request', async () => {
  const app = initializeApp({ apiKey: 'emulator-only', projectId, appId: '1:123456789:web:emulator' }, 'wathiqa-ai-sdk-test')
  try {
    const ai = getAI(app, { backend: new GoogleAIBackend() })
    const model = getGenerativeModel(ai, {
      mode: InferenceMode.ONLY_IN_CLOUD,
      inCloudParams: { model: 'gemini-3.5-flash-lite' },
    })
    assert.ok(model instanceof GenerativeModel)
  } finally {
    await deleteApp(app)
  }
})
