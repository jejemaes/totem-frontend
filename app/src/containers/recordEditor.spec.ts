import { describe, expect, it } from 'vitest'

import { afterRun, confirmsLeave, removalsLast } from './recordEditor'

describe('afterRun', () => {
  it('leaves a record that is gone, whatever else the action says', () => {
    expect(afterRun({ removes: true, reload: true }, { id: '1' })).toBe('leave')
  })

  it('re-seeds from an answered record, before any reload', () => {
    expect(afterRun({ reload: true }, { id: '1' })).toBe('replace')
  })

  it('reloads when asked, and otherwise stays', () => {
    expect(afterRun({ reload: true }, undefined)).toBe('reload')
    expect(afterRun({}, undefined)).toBe('stay')
    expect(afterRun({}, null)).toBe('stay')
  })
})

describe('confirmsLeave', () => {
  const edited = { dirty: true, leaving: false, isNew: false, saved: null }

  it('asks when an edit is unsaved', () => {
    expect(confirmsLeave(edited)).toBe(true)
    expect(confirmsLeave({ ...edited, dirty: false })).toBe(false)
  })

  it('never asks on the way out after a delete', () => {
    expect(confirmsLeave({ ...edited, leaving: true })).toBe(false)
  })

  it("never asks on a create's redirect to the new record", () => {
    expect(confirmsLeave({ ...edited, isNew: true, saved: 'create' })).toBe(false)
    expect(confirmsLeave({ ...edited, isNew: true, saved: null })).toBe(true)
  })
})

describe('removalsLast', () => {
  it('moves the removals last, keeping every other order', () => {
    const order = removalsLast([
      { key: 'delete', removes: true },
      { key: 'confirm' },
      { key: 'archive', removes: true },
      { key: 'chart' },
    ]).map((a) => a.key)
    expect(order).toEqual(['confirm', 'chart', 'delete', 'archive'])
  })
})
