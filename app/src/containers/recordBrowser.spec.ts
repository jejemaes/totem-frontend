import { describe, expect, it } from 'vitest'

import { createViewSlot } from './recordBrowser'

const view = (): { reload(): Promise<void> } => ({ reload: async () => undefined })

describe('createViewSlot', () => {
  it('talks to the view attached last', () => {
    const slot = createViewSlot()
    const table = view()
    slot.attach(table)
    expect(slot.current()).toBe(table)
  })

  it('keeps the new view when the old one detaches after it mounted -- a switch', () => {
    const slot = createViewSlot()
    const table = view()
    const cards = view()
    const detachTable = slot.attach(table)
    slot.attach(cards)
    detachTable()
    expect(slot.current()).toBe(cards)
  })

  it('is empty once its view detached', () => {
    const slot = createViewSlot()
    const detach = slot.attach(view())
    detach()
    expect(slot.current()).toBeNull()
  })
})
