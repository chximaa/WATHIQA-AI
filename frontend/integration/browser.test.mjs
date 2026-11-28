import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright-core'

function pdf(text) {
  const stream = `BT /F1 16 Tf 50 750 Td (${text}) Tj ET`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ]
  let source = '%PDF-1.7\n'
  const offsets = [0]
  for (const [index, object] of objects.entries()) {
    offsets.push(source.length)
    source += `${index + 1} 0 obj\n${object}\nendobj\n`
  }
  const xref = source.length
  source += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`
  source += offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')
  source += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(source)
}

test('production browser flow: upload, extract, compare, reload offline, and delete', { timeout: 60_000 }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.WATHIQA_CHROMIUM || '/usr/bin/chromium' })
  const base = process.env.WATHIQA_QA_ORIGIN || 'http://127.0.0.1:4373'
  const screenshots = process.env.WATHIQA_SCREENSHOTS
  const context = await browser.newContext({ viewport: { width: 1440, height: 980 } })
  const page = await context.newPage()
  const uploads = []
  page.on('request', (request) => { if (request.method() === 'POST' && request.url().includes('/api/documents/')) uploads.push(request.url()) })
  try {
    await page.goto(base)
    await page.getByRole('heading', { name: /Understand your documents anywhere/ }).waitFor()
    if (screenshots) {
      await mkdir(screenshots, { recursive: true })
      await page.screenshot({ path: resolve(screenshots, 'landing.png'), animations: 'disabled' })
    }
    await page.getByRole('link', { name: 'Open workspace' }).first().click()
    await page.getByText('Connected', { exact: true }).waitFor()
    const filePicker = page.getByLabel('Upload PDF')
    for (const [name, date] of [['original.pdf', '2026-12-12'], ['revised.pdf', '2026-12-16']]) {
      await filePicker.setInputFiles({ name, mimeType: 'application/pdf', buffer: pdf('Application deadline: ' + date) })
      await page.getByRole('link', { name: new RegExp(name.replace('.', '\\.')) }).waitFor()
    }
    assert.equal(uploads.length, 0)
    if (screenshots) await page.screenshot({ path: resolve(screenshots, 'dashboard.png'), animations: 'disabled', fullPage: true })

    await page.getByRole('link', { name: /original.pdf/ }).click()
    await page.getByTitle('PDF preview of original.pdf').waitFor()
    const downloaded = page.waitForEvent('download')
    await page.getByRole('link', { name: 'Download PDF' }).click()
    assert.equal((await downloaded).suggestedFilename(), 'original.pdf')

    await page.getByRole('button', { name: 'Send PDF to Python API' }).click()
    await page.getByText('2026-12-12', { exact: false }).first().waitFor()
    assert.equal(uploads.length, 1)
    await page.getByRole('button', { name: 'Read metadata with Python API' }).click()
    await page.getByRole('heading', { name: 'PDF metadata' }).waitFor()
    await page.getByText('Clean a text excerpt', { exact: true }).click()
    await page.getByLabel('Text to clean').fill('Deadline:   2026-12-12')
    await page.getByRole('button', { name: 'Send excerpt to Python API' }).click()
    await page.getByRole('heading', { name: 'Normalized text' }).waitFor()
    assert.equal(uploads.length, 3)

    await page.getByRole('link', { name: 'Compare Documents' }).click()
    await page.getByLabel('Original PDF').selectOption({ label: 'original.pdf' })
    await page.getByLabel('Revised PDF').selectOption({ label: 'revised.pdf' })
    await page.getByRole('button', { name: 'Compare with Python API' }).click()
    await page.getByRole('heading', { name: 'Comparison report' }).waitFor()
    await page.getByText('modified · Change 1').click()
    await page.getByText('Application deadline: 2026-12-16', { exact: true }).waitFor()
    assert.equal(uploads.length, 4)
    if (screenshots) await page.screenshot({ path: resolve(screenshots, 'comparison.png'), animations: 'disabled', fullPage: true })
    await page.getByRole('link', { name: 'Dashboard' }).click()
    await page.getByRole('button', { name: 'Load API activity' }).click()
    await page.getByText('Pages processed', { exact: true }).waitFor()
    await page.getByRole('link', { name: 'Compare Documents' }).click()

    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
    await context.setOffline(true)
    await page.reload()
    await page.getByRole('heading', { name: 'Compare Documents' }).waitFor()
    await page.getByRole('link', { name: 'AI Assistant' }).click()
    await page.getByRole('heading', { name: 'AI Assistant' }).waitFor()
    await page.getByLabel('Document', { exact: true }).selectOption({ label: 'original.pdf' })
    await page.getByRole('button', { name: 'Extract text in browser' }).click()
    await page.getByText('Read extracted text', { exact: true }).click()
    await page.getByText('Application deadline: 2026-12-12', { exact: true }).waitFor()
    assert.equal(uploads.length, 4)

    await page.getByRole('link', { name: 'My Documents' }).click()
    await page.getByRole('button', { name: 'Delete original.pdf' }).click()
    await page.getByRole('link', { name: /original.pdf/ }).waitFor({ state: 'detached' })
    await page.getByRole('link', { name: 'My Documents' }).click()
    await page.reload()
    await page.getByRole('link', { name: /revised.pdf/ }).waitFor()
    assert.equal(await page.getByRole('link', { name: /original.pdf/ }).count(), 0)

    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'Open navigation' }).click()
    await page.getByRole('link', { name: 'Privacy Center' }).click()
    const otherTab = await context.newPage()
    await otherTab.goto(`${base}/app/privacy`)
    const block = 'Block cloud AI on this browser'
    await otherTab.getByRole('checkbox', { name: block, checked: false }).waitFor()
    await page.getByLabel(block).check()
    await otherTab.getByRole('checkbox', { name: block, checked: true }).waitFor()
    await otherTab.close()
    await page.reload()
    assert.equal(await page.getByLabel('Block cloud AI on this browser').isChecked(), true)

    console.log('Chromium Prompt API:', await page.evaluate(async () => {
      if (!('LanguageModel' in window)) return 'absent'
      try {
        return await window.LanguageModel.availability({ expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] })
      } catch { return 'unavailable' }
    }))
  } finally {
    await browser.close()
  }
})

test('guest AI flow with a simulated Chrome Prompt API and protected Firebase history', { timeout: 40_000 }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.WATHIQA_CHROMIUM || '/usr/bin/chromium' })
  const base = process.env.WATHIQA_QA_ORIGIN || 'http://127.0.0.1:4373'
  const context = await browser.newContext()
  const page = await context.newPage()
  const remoteRequests = []
  const origin = new URL(base).origin
  page.on('request', (request) => {
    const target = new URL(request.url())
    if ((target.protocol === 'http:' || target.protocol === 'https:') && target.origin !== origin) {
      remoteRequests.push(target.origin)
    }
  })

  try {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'LanguageModel', {
        configurable: true,
        value: {
          availability: async () => 'available',
          create: async () => ({
            async prompt(input) {
              if (!input.includes('Application deadline: 2026-12-12')) throw new Error('Missing PDF evidence')
              return 'Deadline December 12 [p. 1]. Unsupported reference [p. 999].'
            },
            destroy() {},
          }),
        },
      })
    })
    await page.goto(`${base}/app/documents`)
    await page.getByLabel('Upload PDF').setInputFiles({
      name: 'sample.pdf',
      mimeType: 'application/pdf',
      buffer: pdf('Application deadline: 2026-12-12'),
    })
    await page.getByRole('link', { name: /sample.pdf/ }).click()
    await page.getByRole('link', { name: 'Analyze PDF' }).click()
    await page.getByRole('button', { name: 'Extract text in browser' }).click()
    await page.getByLabel('Execution preference').selectOption('local')
    await page.getByRole('button', { name: 'Generate', exact: true }).click()
    await page.getByText('On-device AI', { exact: true }).waitFor()
    await page.getByText('References to pages outside the supplied excerpts were removed.').waitFor()
    assert.equal(await page.getByText(/\[p\. 999\]/).count(), 0)
    await page.getByRole('link', { name: 'History', exact: true }).click()
    await page.getByText(/Concise summary · sample.pdf/).waitFor()
    await page.getByRole('link', { name: 'Privacy Center', exact: true }).click()
    await page.getByRole('button', { name: 'Clear browser history', exact: true }).click()
    await page.getByRole('button', { name: 'Delete browser history', exact: true }).click()
    await page.getByText('Browser history cleared.').waitFor()
    await page.getByRole('link', { name: 'History', exact: true }).click()
    await page.getByText(/No saved analyses yet/).waitFor()

    await page.goto(`${base}/app/history/firebase`)
    await page.waitForURL('**/app/settings')
    await page.getByRole('heading', { name: 'Settings' }).waitFor()
    assert.deepEqual([...new Set(remoteRequests)], [])
  } finally {
    await browser.close()
  }
})
