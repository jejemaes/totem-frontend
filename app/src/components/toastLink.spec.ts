import { describe, expect, it } from 'vitest'

import { isToastLink } from './toastLink'

describe('isToastLink', () => {
  it('accepts a named route with a label', () => {
    expect(isToastLink({ to: { name: 'expenses', query: { id: 'a,b' } }, label: 'Show' })).toBe(
      true,
    )
  })

  it('refuses anything else', () => {
    expect(isToastLink(undefined)).toBe(false)
    expect(isToastLink({ label: 'Show' })).toBe(false)
    expect(isToastLink({ to: { name: 'x' } })).toBe(false)
  })
})
