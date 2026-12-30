/**
 * The filter set a record view reads: its container's when it sits under one
 * (RECORD_BROWSER), its own otherwise.
 *
 * A view under a container draws no filter bar, but still reads the filters
 * itself -- its empty block says "No expense matches “rent”". Reading its own
 * useFilter there would show a set the container's bar never writes: right
 * after an F5, both read the same URL and agree; one keystroke later, they
 * no longer do.
 */

import { inject } from 'vue'

import type { ListFilters } from '@/api/list'
import type { FilterFields } from '@/components/filters/filters'
import { RECORD_BROWSER, type RecordBrowserContext } from '@/components/records/context'

import { useFilter, type RecordFilters, type UseFilterOptions } from './useFilter'

export function useRecordFilters<F extends ListFilters>(
  fields: FilterFields,
  options: UseFilterOptions,
): RecordFilters<F> {
  const browser = inject(RECORD_BROWSER, null) as RecordBrowserContext<F> | null
  return browser ? browser.filter : useFilter<F>(fields, options)
}
