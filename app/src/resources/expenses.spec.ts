import { describe, expect, it } from 'vitest'

import { displayExpense, expenseFormData, expensePaymentStatusLabel } from './expenses'

const REQUIRED = { contact: 'c', account: 'a', date: '2026-11-02', amount_total: 120.5 }

describe('expenseFormData', () => {
  it('leaves a null out, since a form part cannot carry one', () => {
    const body = expenseFormData({ ...REQUIRED, reference: null, due_date: null }, null)
    expect([...body.keys()]).toEqual(['contact', 'account', 'date', 'amount_total'])
  })

  it('sends the amount as its decimal string', () => {
    expect(expenseFormData(REQUIRED, null).get('amount_total')).toBe('120.5')
  })

  it('puts the file under `file_content`, only when there is one', () => {
    const file = new Blob(['%PDF'], { type: 'application/pdf' })
    expect(expenseFormData(REQUIRED, file).get('file_content')).toBeInstanceOf(Blob)
    expect(expenseFormData(REQUIRED, null).has('file_content')).toBe(false)
  })
})

describe('displayExpense', () => {
  it('reads the number with the name, before the reference', () => {
    expect(
      displayExpense({ id: '1', number: 'EXP/2026/00001', name: 'Rent', reference: 'F-42' }),
    ).toBe('EXP/2026/00001 · Rent')
  })

  it('reads the number, with the reference when there is one', () => {
    expect(displayExpense({ id: '1', number: 'EXP/2026/00001', reference: 'F-42' })).toBe(
      'EXP/2026/00001 (F-42)',
    )
    expect(displayExpense({ id: '1', number: 'EXP/2026/00001', reference: null })).toBe(
      'EXP/2026/00001',
    )
  })

  it('falls back to the id for a record restored from a URL', () => {
    expect(displayExpense({ id: '01J' })).toBe('01J')
  })
})

describe('expensePaymentStatusLabel', () => {
  it('labels a known status, and shows an unknown one raw', () => {
    expect(expensePaymentStatusLabel('partially_paid')).toBe('Partially paid')
    expect(expensePaymentStatusLabel('refunded')).toBe('refunded')
    expect(expensePaymentStatusLabel(null)).toBe('')
  })
})
