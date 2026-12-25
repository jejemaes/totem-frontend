import { describe, expect, it } from 'vitest'

import { ApiError } from '@/api/client'

import {
  uploadedLocation,
  uploadedSummary,
  uploadedToast,
  uploadFailureMessage,
  uploadRefusal,
  uploadValues,
} from './upload'

const MB = 1024 * 1024

describe('uploadRefusal', () => {
  it('holds a single-file button to one file, whatever maxCount says', () => {
    const files = [
      { name: 'a.pdf', size: 1 },
      { name: 'b.pdf', size: 1 },
    ]
    expect(uploadRefusal(files, { maxCount: 20 })).toBe(
      '2 files chosen; at most 1 can be uploaded at once.',
    )
    expect(uploadRefusal(files, { multiple: true, maxCount: 20 })).toBeNull()
  })

  it('refuses a batch over the count', () => {
    const files = Array.from({ length: 3 }, (_, i) => ({ name: `${i}.pdf`, size: 1 }))
    expect(uploadRefusal(files, { multiple: true, maxCount: 2 })).toBe(
      '3 files chosen; at most 2 can be uploaded at once.',
    )
  })

  it('names the first file over the size', () => {
    const files = [
      { name: 'ok.pdf', size: MB },
      { name: 'big.pdf', size: 3 * MB },
    ]
    expect(uploadRefusal(files, { multiple: true, maxBytes: 2 * MB })).toBe(
      '“big.pdf” is 3 MB; the limit is 2 MB per file.',
    )
  })

  it('has no limit of its own on a multiple button', () => {
    const files = Array.from({ length: 50 }, (_, i) => ({ name: `${i}`, size: 10 ** 9 }))
    expect(uploadRefusal(files, { multiple: true })).toBeNull()
  })
})

describe('uploadValues', () => {
  it('lets a filled field win over a default', () => {
    expect(uploadValues<{ type: string }>({ type: 'receipt' }, { type: 'invoice' })).toEqual({
      type: 'invoice',
    })
  })

  it('keeps a default the form does not show', () => {
    expect(uploadValues<{ type: string; tags: string[] }>({ type: 'receipt' }, { tags: [] }))
      .toEqual({ type: 'receipt', tags: [] })
  })

  it('works with no defaults at all', () => {
    expect(uploadValues<{ a: number }>(undefined, { a: 1 })).toEqual({ a: 1 })
  })
})

describe('uploadFailureMessage', () => {
  it("reads a 422's joined messages", () => {
    const error = new ApiError('The file must be a PDF or an image.', 422, {
      files: 'The file must be a PDF or an image.',
    })
    expect(uploadFailureMessage(error)).toBe('The file must be a PDF or an image.')
  })

  it("reads the OCR route's 503", () => {
    expect(uploadFailureMessage(new ApiError('The OCR service is not set up.', 503))).toBe(
      'The OCR service is not set up.',
    )
  })

  it('falls back on anything else', () => {
    expect(uploadFailureMessage(new TypeError('Failed to fetch'))).toBe(
      'The files could not be uploaded.',
    )
  })
})

describe('uploadedLocation', () => {
  const routes = { list: 'expenses', form: 'expense-edit' }

  it('opens the form of a single record', () => {
    expect(uploadedLocation(['a'], routes)).toEqual({ name: 'expense-edit', params: { id: 'a' } })
  })

  it('narrows the list to several, through `?id=`', () => {
    expect(uploadedLocation(['a', 'b'], routes)).toEqual({
      name: 'expenses',
      query: { id: 'a,b' },
    })
  })

  it('has nowhere to go for none', () => {
    expect(uploadedLocation([], routes)).toBeNull()
  })
})

describe('uploadedSummary', () => {
  it('counts in the singular and the plural', () => {
    expect(uploadedSummary(1)).toBe('1 file uploaded.')
    expect(uploadedSummary(3)).toBe('3 files uploaded.')
  })
})

describe('uploadedToast', () => {
  const routes = { list: 'documents', form: 'document-edit' }

  it('links to the records created', () => {
    expect(uploadedToast(['a', 'b'], routes)).toEqual({
      severity: 'success',
      summary: '2 files uploaded.',
      life: 8000,
      data: { to: { name: 'documents', query: { id: 'a,b' } }, label: 'Show them' },
    })
  })

  it('has no link when nothing was created', () => {
    expect(uploadedToast([], routes).data).toBeUndefined()
  })
})
