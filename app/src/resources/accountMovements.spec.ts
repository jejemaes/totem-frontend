import { describe, expect, it } from 'vitest'

import { movementOriginLabel } from './accountMovements'

describe('movementOriginLabel', () => {
  it('labels a known origin, shows an unknown one raw, and nothing for none', () => {
    expect(movementOriginLabel('expense')).toBe('Expense')
    expect(movementOriginLabel('order')).toBe('order')
    expect(movementOriginLabel(null)).toBe('')
  })
})
