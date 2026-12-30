/*
 * RECORD_BROWSER: what a container -- the filter bar, the selection bar, and
 * one record view under them -- hands the view it mounts.
 *
 * The container OWNS the filter set and the selection: they outlive the view,
 * which is swapped on a switch between the table and the cards (`v-if`, one
 * at a time, so the URL keeps one writer). The view sends what the container
 * holds, and reports back what the bars need -- the busy flag, the count, a
 * way to reload.
 *
 * provide/inject rather than props on the slot: the page writes the slot's
 * content, the container cannot hand it props; and a parent gets no ref on
 * its slot's content, while the bar's refresh button needs the mounted view's
 * reload(). The same idiom as FORM_CONTEXT between <Form> and its <Field>s.
 *
 * OPTIONAL on the views' side: with no container above it, a view runs on its
 * own props. With one, the container's word wins. Either way the view draws
 * NO bar: the filter bar and the selection bar are the container's alone -- a
 * bar drawn twice, or by the view one switch and the container the next, is
 * the drift this exists to end.
 */

import type { InjectionKey, Ref } from 'vue'

import type { ListFilters } from '@/api/list'
import type { RecordFilters } from '@/composables/useFilter'

/** What the mounted view lends the container. */
export interface RecordViewHandle {
  reload(): Promise<void>
  /**
   * The label the view shows for a field -- a table's column header -- so a
   * refusal in the container's banner names the field as the user sees it.
   * Absent: the container humanizes the API name.
   */
  labelOf?(field: string): string
}

export type RecordViewMode = 'display' | 'selection'

export interface RecordBrowserContext<F extends ListFilters = ListFilters> {
  /** The filter set the container's bar writes and the view sends. */
  filter: RecordFilters<F>
  /**
   * What the screen fixes and the user cannot change (an account's
   * movements): sent by the view, carried by the container's selection
   * actions -- one value for both, or a "Select all" acts beyond the list.
   */
  domain: ListFilters | undefined
  /** The mounted view owns the URL -- page, sort, filters -- for the container. */
  syncUrl: boolean
  /** `selection`: a picker, whose selection is a VALUE (a many2many's). */
  mode: RecordViewMode
  /** The checked ids, across pages. Written by the view, read by the bar. */
  selection: Ref<string[]>
  /** "Select all": the whole query, its ids unknown -- `selection` is empty meanwhile. */
  allSelected: Ref<boolean>
  /** Called by the view once mounted; the returned function detaches it. */
  attach(handle: RecordViewHandle): () => void
  setLoading(busy: boolean): void
  /** The number of RECORDS the query matches: a chart, counting groups, never calls it. */
  setTotal(total: number): void
}

export const RECORD_BROWSER: InjectionKey<RecordBrowserContext> = Symbol('RECORD_BROWSER')

/** What a view decides from its own props and the container above it, if any. */
export interface RecordViewBinding<F extends ListFilters> {
  filters: F | undefined
  domain: ListFilters | undefined
  syncUrl: boolean
  mode: RecordViewMode
}

/**
 * The container's word over the view's props, when there is one. A view in
 * selection mode never owns the URL, whoever asked: its selection is a value
 * built across searches, in a Dialog over a page whose query string is not
 * its own.
 */
export function bindRecordView<F extends ListFilters>(
  own: { filters?: F; domain?: ListFilters; syncUrl: boolean; mode: RecordViewMode },
  browser: RecordBrowserContext<F> | null,
): RecordViewBinding<F> {
  const mode = browser ? browser.mode : own.mode
  const syncUrl = browser ? browser.syncUrl : own.syncUrl
  return {
    filters: browser ? browser.filter.filters : own.filters,
    domain: browser ? browser.domain : own.domain,
    syncUrl: syncUrl && mode === 'display',
    mode,
  }
}
