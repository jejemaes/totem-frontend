import { describe, expect, it } from 'vitest'

import { formatIban } from './bankIdentifiers'

describe('formatIban', () => {
  it('prints the electronic form by groups of four', () => {
    expect(formatIban('FR7630006000011234567890189')).toBe('FR76 3000 6000 0112 3456 7890 189')
  })

  it('reads a typed one alike, and nothing as null', () => {
    expect(formatIban(' fr76 3000 6000 ')).toBe('FR76 3000 6000')
    expect(formatIban('')).toBeNull()
    expect(formatIban(null)).toBeNull()
  })
})
