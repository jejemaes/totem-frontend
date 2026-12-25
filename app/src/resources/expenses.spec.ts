import { describe, expect, it } from 'vitest'

import {
  displayExpense,
  expenseFormData,
  expensePaymentStatusLabel,
  expenseStatusLabel,
  expenseStatusSeverity,
  expenseTypeLabel,
  expenseUploadFormData,
} from './expenses'

const COMPLETE = {
  contact: 'c',
  account: 'a',
  date: '2026-11-02',
  amount_subtotal: 100,
  amount_tax: 20.5,
}

describe('expenseFormData', () => {
  it('leaves a null out, since a form part cannot carry one', () => {
    const body = expenseFormData({ ...COMPLETE, reference: null, due_date: null }, null)
    expect([...body.keys()]).toEqual(['contact', 'account', 'date', 'amount_subtotal', 'amount_tax'])
  })

  it('sends a draft with nothing but a name', () => {
    const body = expenseFormData({ name: 'Taxi', contact: null, amount_subtotal: null }, null)
    expect([...body.keys()]).toEqual(['name'])
  })

  it('sends the amounts as their decimal strings, never a total', () => {
    const body = expenseFormData(COMPLETE, null)
    expect(body.get('amount_subtotal')).toBe('100')
    expect(body.get('amount_tax')).toBe('20.5')
    expect(body.has('amount_total')).toBe(false)
  })

  it('puts the file under `file_content`, only when there is one', () => {
    const file = new Blob(['%PDF'], { type: 'application/pdf' })
    expect(expenseFormData(COMPLETE, file).get('file_content')).toBeInstanceOf(Blob)
    expect(expenseFormData(COMPLETE, null).has('file_content')).toBe(false)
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

describe('expenseStatusLabel', () => {
  it('labels a known status, and shows an unknown one raw', () => {
    expect(expenseStatusLabel('done')).toBe('Done')
    expect(expenseStatusLabel('archived')).toBe('archived')
    expect(expenseStatusLabel(undefined)).toBe('')
  })
})

describe('expenseStatusSeverity', () => {
  it('reads done green, cancelled red, anything else neutral', () => {
    expect(expenseStatusSeverity('done')).toBe('success')
    expect(expenseStatusSeverity('cancelled')).toBe('danger')
    expect(expenseStatusSeverity('draft')).toBe('secondary')
    expect(expenseStatusSeverity(null)).toBe('secondary')
  })
})

describe('expenseTypeLabel', () => {
  it('labels a known type, and shows an unknown one raw', () => {
    expect(expenseTypeLabel('receipt')).toBe('Receipt')
    expect(expenseTypeLabel('credit_note')).toBe('credit_note')
    expect(expenseTypeLabel(null)).toBe('')
  })
})

describe('expenseUploadFormData', () => {
  it('sends one `files` part per file, in order', () => {
    const a = new Blob(['a'])
    const b = new Blob(['b'])
    const body = expenseUploadFormData({}, [a, b])
    expect([...body.keys()]).toEqual(['files', 'files'])
  })

  it('shares the type, the account and the category, leaving a null out', () => {
    const body = expenseUploadFormData(
      { type: 'receipt', account: 'acc', category: null },
      [new Blob(['a'])],
    )
    expect(body.get('type')).toBe('receipt')
    expect(body.get('account')).toBe('acc')
    expect(body.has('category')).toBe(false)
  })
})
