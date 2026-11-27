// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { Assistant } from './Assistant'

const generate = vi.hoisted(() => vi.fn())
vi.mock('./firebase', () => ({ firebase: {} }))
vi.mock('./hybridAI', () => ({
  generate,
  aiError: (error: Error) => error.message,
}))
vi.mock('./pdfText', () => ({
  readPdfText: async () => ({
    pages: [{ number: 1, text: 'The application deadline is December 12.' }],
    skippedPages: 0,
    truncated: false,
  }),
}))

afterEach(() => {
  vi.clearAllMocks()
  cleanup()
})

it('requires per-request cloud consent and resets it after submitting', async () => {
  const user = userEvent.setup()
  const addHistory = vi.fn().mockResolvedValue(undefined)
  generate.mockResolvedValue({ source: 'in_cloud', text: 'Mock result [p. 1]' })
  render(
    <MemoryRouter>
      <Assistant
        documents={[{ id: 'sample', pdf: new Blob(), name: 'guide.pdf', size: 0, addedAt: 0 }]}
        initialId="sample"
        uid="owner"
        cloudEnabled
        local={{
          availability: 'available',
          progress: undefined,
          error: '',
          refresh: async () => 'available',
          download: async () => {},
        }}
        addHistory={addHistory}
      />
    </MemoryRouter>,
  )
  await user.click(screen.getByRole('button', { name: 'Extract text in browser' }))
  await user.selectOptions(await screen.findByLabelText('Execution preference'), 'cloud')
  const submit = screen.getByRole<HTMLButtonElement>('button', { name: 'Generate' })
  expect(submit.disabled).toBe(true)
  expect(generate).not.toHaveBeenCalled()
  const consent = screen.getByRole<HTMLInputElement>('checkbox', { name: /Allow cloud AI for this request/ })
  await user.click(consent)
  await user.click(submit)
  await waitFor(() => expect(addHistory).toHaveBeenCalledOnce())
  expect(generate.mock.calls[0][1]).toMatchObject({ consent: true, preference: 'cloud', uid: 'owner' })
  expect(consent.checked).toBe(false)
  expect(submit.disabled).toBe(true)
})

it('submits on-device first without consent and keeps a local result', async () => {
  const user = userEvent.setup()
  const addHistory = vi.fn().mockResolvedValue(undefined)
  generate.mockResolvedValue({ source: 'on_device', text: 'Mock on-device result' })
  render(
    <MemoryRouter>
      <Assistant
        documents={[{ id: 'sample', pdf: new Blob(), name: 'guide.pdf', size: 0, addedAt: 0 }]}
        initialId="sample"
        cloudEnabled={false}
        local={{
          availability: 'available',
          progress: undefined,
          error: '',
          refresh: async () => 'available',
          download: async () => {},
        }}
        addHistory={addHistory}
      />
    </MemoryRouter>,
  )
  await user.click(screen.getByRole('button', { name: 'Extract text in browser' }))
  await user.click(await screen.findByRole('button', { name: 'Generate' }))
  await screen.findByText('Mock on-device result')
  expect(generate.mock.calls[0][1]).toMatchObject({
    consent: false,
    preference: 'automatic',
    signedIn: false,
  })
  expect(addHistory.mock.calls[0][0]).toMatchObject({ source: 'on_device', ownerUid: null })
})
