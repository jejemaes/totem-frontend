import { describe, expect, it, vi } from 'vitest'

import type { SelectionAction, SelectionEntry } from './actions'
import { selectionFilter, selectionLabel, selectionMenuItems } from './selectionBar'

const ALL = (): boolean => true

function action(key: string, extra: Partial<SelectionAction> = {}): SelectionAction {
  return { key, label: key, run: () => undefined, ...extra }
}

describe('selectionFilter', () => {
  it('carries every id, as strings, in a copy', () => {
    const ids = ['a', 2]
    const filter = selectionFilter(ids)
    expect(filter).toEqual({ id: ['a', '2'] })
    expect(filter.id).not.toBe(ids)
  })
})

describe('selectionLabel', () => {
  it('counts the selection', () => {
    expect(selectionLabel(1)).toBe('1 selected')
    expect(selectionLabel(12)).toBe('12 selected')
  })
})

describe('selectionMenuItems', () => {
  it('hides what the user may not do, and the rules left orphaned', () => {
    const entries: SelectionEntry[] = [
      action('export'),
      { separator: true },
      action('delete', { permission: 'totem.doc.delete' }),
    ]
    const can = (permission: string): boolean => permission !== 'totem.doc.delete'
    expect(selectionMenuItems(entries, can, false, () => undefined).map((i) => i.label)).toEqual([
      'export',
    ])
  })

  it('binds each entry to its own action', () => {
    const execute = vi.fn()
    const confirm = action('confirm')
    const [, , item] = selectionMenuItems(
      [action('export'), { separator: true }, confirm],
      ALL,
      false,
      execute,
    )
    item.command?.({ originalEvent: new Event('click'), item })
    expect(execute).toHaveBeenCalledWith(confirm)
  })

  it('disables every entry while an action runs', () => {
    const items = selectionMenuItems([action('export'), action('confirm')], ALL, true, () => {})
    expect(items.every((item) => item.disabled === true)).toBe(true)
  })
})
