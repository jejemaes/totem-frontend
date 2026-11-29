import { describe, expect, it } from 'vitest'

import { isPaymentDeletable, paymentTargetPayload } from './payments'

describe('paymentTargetPayload', () => {
  it('sends the expense with an expense target', () => {
    expect(paymentTargetPayload({ target_type: 'expense', expense: 'I1' })).toEqual({
      target_type: 'expense',
      expense: 'I1',
    })
  })

  it('clears an expense still picked once the target is none', () => {
    expect(paymentTargetPayload({ target_type: null, expense: 'I1' })).toEqual({
      target_type: null,
      expense: null,
    })
    expect(paymentTargetPayload({ target_type: '' })).toEqual({
      target_type: null,
      expense: null,
    })
  })

  it('leaves the target out of a PATCH changing the expense only', () => {
    expect(paymentTargetPayload({ expense: 'I2' })).toEqual({ expense: 'I2' })
  })

  it('sends nothing when neither key was edited', () => {
    expect(paymentTargetPayload({})).toEqual({})
  })
})

describe('isPaymentDeletable', () => {
  it('allows a draft or a cancelled payment only', () => {
    expect(isPaymentDeletable('draft')).toBe(true)
    expect(isPaymentDeletable('cancelled')).toBe(true)
    expect(isPaymentDeletable('done')).toBe(false)
    expect(isPaymentDeletable('pending')).toBe(false)
    expect(isPaymentDeletable(undefined)).toBe(false)
  })
})
