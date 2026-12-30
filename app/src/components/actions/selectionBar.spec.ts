import { describe, expect, it, vi } from 'vitest'

import type { SelectionAction, SelectionEntry } from './actions'
import {
  selectAllOffer,
  selectionCount,
  selectionFilter,
  selectionLabel,
  selectionMenuItems,
} from './selectionBar'

const ALL = (): boolean => true

function action(key: string, extra: Partial<SelectionAction> = {}): SelectionAction {
  return { key, label: key, run: () => undefined, ...extra }
}

describe('selectionFilter', () => {
  const request = { search: 'rent', status: ['draft'], account: 'mine' }
  const domain = { account: 'mine' }

  it('hands picked rows as their ids, under the domain, without the search', () => {
    expect(selectionFilter({ all: false, ids: ['a', 2] }, request, domain)).toEqual({
      account: 'mine',
      id: ['a', '2'],
    })
  })

  it('hands the ids alone on a list with no domain', () => {
    expect(selectionFilter({ all: false, ids: ['a'] }, { search: 'x' })).toEqual({ id: ['a'] })
  })

  it('hands "all" as the request filters, domain included, in a copy', () => {
    const filter = selectionFilter({ all: true, ids: [] }, request, domain)
    expect(filter).toEqual(request)
    expect(filter).not.toBe(request)
  })
})

describe('selectionCount and selectionLabel', () => {
  it('counts the picked rows', () => {
    expect(selectionCount({ all: false, ids: ['a'] }, 57)).toBe(1)
    expect(selectionLabel({ all: false, ids: ['a', 'b'] }, 57)).toBe('2 selected')
  })

  it('counts the whole list on "all"', () => {
    expect(selectionCount({ all: true, ids: [] }, 57)).toBe(57)
    expect(selectionLabel({ all: true, ids: [] }, 57)).toBe('All 57 selected')
  })
})

describe('selectAllOffer', () => {
  it('offers the whole list while some of it is left', () => {
    expect(selectAllOffer({ all: false, ids: ['a'] }, 57)).toBe(57)
  })

  it('offers nothing once everything is selected, either way', () => {
    expect(selectAllOffer({ all: true, ids: [] }, 57)).toBeNull()
    expect(selectAllOffer({ all: false, ids: ['a', 'b'] }, 2)).toBeNull()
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
