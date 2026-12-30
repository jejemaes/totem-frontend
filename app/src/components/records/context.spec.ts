import { computed, ref } from 'vue'
import { describe, expect, it } from 'vitest'

import { bindRecordView, type RecordBrowserContext } from './context'

type Filters = { search: string | null }

function browser(
  extra: Partial<RecordBrowserContext<Filters>> = {},
): RecordBrowserContext<Filters> {
  return {
    filter: {
      filters: { search: 'rent' },
      setFilters: () => undefined,
      updateFilters: () => undefined,
      activeFilters: computed(() => []),
    },
    syncUrl: true,
    mode: 'display',
    selection: ref([]),
    allSelected: ref(false),
    attach: () => () => undefined,
    setLoading: () => undefined,
    setTotal: () => undefined,
    ...extra,
  }
}

const own = { filters: { search: 'tax' }, syncUrl: false, mode: 'display' as const }

describe('bindRecordView', () => {
  it('runs on its own props with no container, bars included', () => {
    expect(bindRecordView(own, null)).toEqual({
      filters: { search: 'tax' },
      syncUrl: false,
      mode: 'display',
      ownsBars: true,
    })
  })

  it("takes the container's filters, URL and mode, and leaves it the bars", () => {
    expect(bindRecordView(own, browser())).toEqual({
      filters: { search: 'rent' },
      syncUrl: true,
      mode: 'display',
      ownsBars: false,
    })
  })

  it('never owns the URL in selection mode', () => {
    expect(bindRecordView({ ...own, syncUrl: true, mode: 'selection' }, null).syncUrl).toBe(false)
    expect(bindRecordView(own, browser({ mode: 'selection' })).syncUrl).toBe(false)
  })
})
