// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { AuthContext } from './authContext'
import { clearDocuments, listDocuments, saveDocument } from './documents'

let currentUser: { uid: string; displayName: string | null; email: string } | null = null

vi.mock('./AuthProvider', () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => (
    <AuthContext.Provider
      value={{ loading: false, user: currentUser as never, error: '', refresh: () => {} }}
    >
      {children}
    </AuthContext.Provider>
  ),
}))

vi.mock('./documents', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./documents')>()),
  listDocuments: vi.fn(),
  saveDocument: vi.fn(),
  clearDocuments: vi.fn(),
}))

const documentFixture = {
  id: 'doc-1',
  ownerUid: 'user-1',
  name: 'brief.pdf',
  size: 36,
  addedAt: 0,
  pdf: new Blob(['%PDF-1.7'], { type: 'application/pdf' }),
}

function start(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  currentUser = { uid: 'user-1', displayName: 'Layla Hassan', email: 'layla@example.com' }
  vi.mocked(listDocuments).mockResolvedValue([])
  vi.mocked(saveDocument).mockResolvedValue(documentFixture)
  vi.mocked(clearDocuments).mockResolvedValue(undefined)
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"status":"ok","service":"wathiqa-api"}')))
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.stubGlobal(
    'URL',
    Object.assign(class extends URL {}, {
      createObjectURL: vi.fn(() => 'blob:pdf-preview'),
      revokeObjectURL: vi.fn(),
    }),
  )
  localStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Phase 1 workspace', () => {
  it('opens the dashboard from the landing page and shows actual API and AI status separately', async () => {
    start('/')
    expect(screen.getByRole('heading', { name: /understand your documents anywhere/i })).toBeDefined()
    await userEvent.click(screen.getAllByRole('link', { name: 'Go to dashboard' })[0])
    expect(await screen.findByRole('heading', { name: 'Welcome back, Layla Hassan' })).toBeDefined()
    expect(await screen.findByText('Connected')).toBeDefined()
    expect(screen.getByText(/^(Unavailable|No Chrome model)$/)).toBeDefined()
  })

  it('adds a PDF from the upload interface and opens its preview', async () => {
    const { getByLabelText } = start('/app')
    await screen.findByText('Nothing here yet')
    const pdf = new File(['%PDF-1.7'], 'brief.pdf', { type: 'application/pdf' })
    await userEvent.upload(getByLabelText('Upload PDF'), pdf)
    expect(saveDocument).toHaveBeenCalledWith(pdf, 'user-1')
    await userEvent.click(await screen.findByRole('link', { name: /brief.pdf/ }))
    expect((await screen.findByTitle('PDF preview of brief.pdf')).getAttribute('src')).toBe(
      'blob:pdf-preview',
    )
  })

  it('shows upload errors', async () => {
    vi.mocked(saveDocument).mockRejectedValueOnce(new Error('This file does not have a valid PDF header.'))
    const { getByLabelText } = start('/app')
    await screen.findByText('Nothing here yet')
    await userEvent.upload(getByLabelText('Upload PDF'), new File(['invalid'], 'bad.pdf'))
    expect((await screen.findByRole('alert')).textContent).toMatch('valid PDF header')
  })

  it('requires confirmation to clear the local library', async () => {
    vi.mocked(listDocuments).mockResolvedValueOnce([documentFixture])
    start('/app/privacy')
    const clear = await screen.findByRole('button', { name: 'Clear library' })
    await waitFor(() => expect((clear as HTMLButtonElement).disabled).toBe(false))
    await userEvent.click(clear)
    expect(clearDocuments).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Delete all PDFs' }))
    expect(clearDocuments).toHaveBeenCalledWith('user-1')
  })

  it('shows a failed health check and allows a retry', async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error('API stopped'))
    start('/app')
    expect(await screen.findByText('API unreachable')).toBeDefined()
    await userEvent.click(screen.getByRole('button', { name: 'Refresh API status' }))
    expect(await screen.findByText('Connected')).toBeDefined()
  })

  it('greets the signed-in user by their account name, in italics', async () => {
    start('/app')
    const name = await screen.findByText('Layla Hassan', { selector: 'h1 em' })
    expect(name.tagName).toBe('EM')
    expect(listDocuments).toHaveBeenCalledWith('user-1')
  })

  it('falls back to the email name when the account has no display name', async () => {
    currentUser = { uid: 'user-2', displayName: null, email: 'sara.ali@example.com' }
    start('/app')
    expect(await screen.findByText('Sara Ali', { selector: 'h1 em' })).toBeDefined()
  })

  it('redirects visitors without a session to the login page', async () => {
    currentUser = null
    start('/app/documents')
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeDefined()
    expect(screen.queryByText('My Documents')).toBeNull()
  })

  it('shows Log in and Sign up on the landing page for visitors and opens the signup tab', async () => {
    currentUser = null
    start('/')
    expect(screen.getByRole('link', { name: 'Log in' })).toBeDefined()
    await userEvent.click(screen.getByRole('link', { name: 'Sign up' }))
    expect(await screen.findByRole('heading', { name: 'Create your account' })).toBeDefined()
    await userEvent.click(screen.getByRole('tab', { name: 'Log in' }))
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeDefined()
  })

  it('filters the library with search', async () => {
    vi.mocked(listDocuments).mockResolvedValue([
      documentFixture,
      { ...documentFixture, id: 'doc-2', name: 'invoice.pdf' },
    ])
    start('/app/documents')
    await screen.findByRole('link', { name: /invoice.pdf/ })
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search your documents' }), 'inv')
    expect(screen.queryByRole('link', { name: /brief.pdf/ })).toBeNull()
    expect(screen.getByRole('link', { name: /invoice.pdf/ })).toBeDefined()
  })
})
