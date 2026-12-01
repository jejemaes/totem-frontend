import { describe, expect, it } from 'vitest'

import { ApiError } from '@/api/client'

import {
  canLookup,
  companyPrefill,
  companySubtitle,
  lookupErrorMessage,
} from './contactCompanyLookup'

describe('canLookup', () => {
  it('asks only from the backend minimum on, spaces excluded', () => {
    expect(canLookup(null)).toBe(false)
    expect(canLookup('a')).toBe(false)
    expect(canLookup(' a ')).toBe(false)
    expect(canLookup('ab')).toBe(true)
  })
})

describe('companyPrefill', () => {
  it('copies the keys the register filled, and the country as its id', () => {
    expect(
      companyPrefill({
        id: null,
        is_company: true,
        display_name: 'Acme',
        name: 'Acme',
        vat: 'BE0123456789',
        street: 'Rue Haute',
        zip: '1000',
        city: 'Brussels',
        country: { id: 'BE', name: 'Belgium' },
      }),
    ).toEqual({
      name: 'Acme',
      vat: 'BE0123456789',
      street: 'Rue Haute',
      zip: '1000',
      city: 'Brussels',
      country: 'BE',
    })
  })

  it('leaves out what the register does not know, so the field keeps its value', () => {
    const values = companyPrefill({ name: 'Acme', email: null, mobile: '  ' })
    expect(values).toEqual({ name: 'Acme' })
    expect('email' in values).toBe(false)
    expect('country' in values).toBe(false)
  })
})

describe('companySubtitle', () => {
  it('joins the city and the VAT number, skipping the missing one', () => {
    expect(companySubtitle({ city: 'Brussels', vat: 'BE0123456789' })).toBe(
      'Brussels · BE0123456789',
    )
    expect(companySubtitle({ vat: 'BE0123456789' })).toBe('BE0123456789')
    expect(companySubtitle({})).toBe('')
  })
})

describe('lookupErrorMessage', () => {
  it('names the two refusals of the register', () => {
    expect(lookupErrorMessage(new ApiError('x', 503))).toBe('The VAT register is not set up.')
    expect(lookupErrorMessage(new ApiError('x', 502))).toBe('The company register is unreachable.')
    expect(lookupErrorMessage(new TypeError('offline'))).toBe(
      'Could not search the company register.',
    )
  })
})
