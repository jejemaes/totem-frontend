import { describe, expect, it } from 'vitest'

import { paymentMethodIbanPayload } from './paymentMethods'

describe('paymentMethodIbanPayload', () => {
  it('sends the IBAN of a bank method', () => {
    expect(paymentMethodIbanPayload({ type: 'bank', iban: 'FR76' })).toEqual({ iban: 'FR76' })
  })

  it('clears an IBAN still in the draft once the method is cash', () => {
    expect(paymentMethodIbanPayload({ type: 'cash', iban: 'FR76' })).toEqual({ iban: null })
    expect(paymentMethodIbanPayload({ type: 'cash' })).toEqual({ iban: null })
  })

  it('leaves the IBAN out of a PATCH that edits neither key', () => {
    expect(paymentMethodIbanPayload({})).toEqual({})
  })

  it('sends a PATCH changing the IBAN only, a blank one as null', () => {
    expect(paymentMethodIbanPayload({ iban: 'DE89' })).toEqual({ iban: 'DE89' })
    expect(paymentMethodIbanPayload({ iban: '  ' })).toEqual({ iban: null })
  })
})
