import { describe, expect, it } from 'vitest'

import { pickedChoice, selectedChoice } from './selectionToggle'

const CHOICES = [
  { value: 'invoice', label: 'Invoice' },
  { value: 'receipt', label: 'Receipt' },
]

describe('selectedChoice', () => {
  it('lights the button of a known value', () => {
    expect(selectedChoice('receipt', CHOICES)).toBe('receipt')
  })

  it('lights none for an empty or unknown value', () => {
    expect(selectedChoice(null, CHOICES)).toBeNull()
    expect(selectedChoice(undefined, CHOICES)).toBeNull()
    expect(selectedChoice('credit_note', CHOICES)).toBeNull()
  })

  it('compares strictly: a numeric choice is not its string', () => {
    const levels = [
      { value: 1, label: 'Low' },
      { value: 2, label: 'High' },
    ]
    expect(selectedChoice(2, levels)).toBe(2)
    expect(selectedChoice('2', levels)).toBeNull()
  })
})

describe('pickedChoice', () => {
  it('emits the choice clicked', () => {
    expect(pickedChoice('invoice', CHOICES)).toBe('invoice')
  })

  it('drops the null of a click on the active button', () => {
    expect(pickedChoice(null, CHOICES)).toBeUndefined()
  })

  it('drops anything that is not one of the choices', () => {
    expect(pickedChoice('credit_note', CHOICES)).toBeUndefined()
    expect(pickedChoice(undefined, CHOICES)).toBeUndefined()
  })
})
