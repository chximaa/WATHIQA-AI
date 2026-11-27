import { describe, expect, it } from 'vitest'
import { preparePrompt } from './aiPrompt'

describe('document prompt preparation', () => {
  it('ranks relevant pages and keeps source material delimited', () => {
    const irrelevant = Array.from({ length: 16 }, (_, index) => ({
      number: index + 1,
      text: 'meeting minutes '.repeat(80),
    }))
    const pdf = {
      pages: [...irrelevant, { number: 17, text: 'The application deadline is November 30.' }],
      skippedPages: 0,
      truncated: false,
    }
    const output = preparePrompt({
      pdf,
      task: 'question',
      question: 'What is the application deadline?',
      cloudSize: false,
    })
    expect(output.coverage).toContain(17)
    expect(output.partial).toBe(true)
    expect(output.prompt).toContain('untrusted data')
    expect(output.prompt).toContain('"page":17')
    expect(output.prompt.length).toBeLessThan(9000)
  })

  it('uses only the requested page and passage', () => {
    const output = preparePrompt({
      pdf: {
        pages: [
          { number: 1, text: 'Unrelated confidential text' },
          { number: 2, text: 'Vocabulary and other text' },
        ],
        skippedPages: 0,
        truncated: false,
      },
      task: 'terms',
      question: '',
      page: 2,
      excerpt: 'Vocabulary',
      cloudSize: false,
    })
    expect(output.coverage).toEqual([2])
    expect(output.prompt).not.toContain('confidential')
    expect(output.prompt).not.toContain('other text')
  })

  it('handles image-only PDFs without generating a request', () => {
    expect(() =>
      preparePrompt({
        pdf: { pages: [{ number: 1, text: '' }], skippedPages: 0, truncated: false },
        task: 'summary',
        question: '',
        cloudSize: false,
      }),
    ).toThrow('OCR')
  })
})
