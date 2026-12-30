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
    domain: { account: 'BANK' },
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

const own = {
  filters: { search: 'tax' },
  domain: { account: 'CASH' },
  syncUrl: false,
  mode: 'display' as const,
}

describe('bindRecordView', () => {
  it('runs on its own props with no container', () => {
    expect(bindRecordView(own, null)).toEqual({
      filters: { search: 'tax' },
      domain: { account: 'CASH' },
      syncUrl: false,
      mode: 'display',
    })
  })

  it("takes the container's filters, domain, URL and mode", () => {
    expect(bindRecordView(own, browser())).toEqual({
      filters: { search: 'rent' },
      domain: { account: 'BANK' },
      syncUrl: true,
      mode: 'display',
    })
  })

  it('never owns the URL in selection mode', () => {
    expect(bindRecordView({ ...own, syncUrl: true, mode: 'selection' }, null).syncUrl).toBe(false)
    expect(bindRecordView(own, browser({ mode: 'selection' })).syncUrl).toBe(false)
  })
})
