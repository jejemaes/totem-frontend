import { describe, expect, it } from 'vitest'

import { emptyMessage } from './emptyState'

describe('emptyMessage', () => {
  it('names the search first, even with filters on', () => {
    expect(emptyMessage({ noun: 'expense', search: 'rent', filtered: true })).toBe(
      'No expense matches “rent”.',
    )
  })

  it('names the filters when there is no search', () => {
    expect(emptyMessage({ noun: 'expense', search: null, filtered: true })).toBe(
      'No expense matches these filters.',
    )
  })

  it('reads a blank search as none', () => {
    expect(emptyMessage({ noun: 'tag', search: '   ' })).toBe('No tag yet.')
  })

  it('takes an override for the empty resource only', () => {
    const none = 'No movement on this account yet.'
    expect(emptyMessage({ noun: 'movement', none })).toBe(none)
    expect(emptyMessage({ noun: 'movement', search: 'x', none })).toBe('No movement matches “x”.')
  })
})
