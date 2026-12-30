/*
 * What a resource's record views share, whatever draws them: how its records
 * are fetched, filtered and sorted, and what can be done to them -- declared
 * ONCE per resource, with no dependency on Vue.
 *
 * Without it every view type re-declared the same thing: DocumentListView and
 * DocumentCardView each passed the same `fetch-page`, `sort-field`,
 * `sortable` and filter declaration, and each listed its own actions -- the
 * table had a Delete the cards did not, and a Download of its own until the
 * two were made to share one. A source is the one place a resource says it;
 * `<ListView :source>` and `<CardView :source>` read it, and so will the
 * containers drawing the filter bar above them.
 *
 * Data, not a component: a list in a Dialog -- a many2many's picker, later --
 * reads the same declaration as the routed page.
 *
 * NOT here: the filter STATE (useFilter's, owned by whoever draws the bar),
 * the page size (the cards and the table page differently), the columns and
 * the card slots (the view's own), and a chart's `fetch-groups` (a different
 * request, a prop of ChartView's own).
 */

import type { ListFilters } from '@/api/list'
import type { ActionEntry, SelectionEntry } from '@/components/actions/actions'
import type { FilterFields } from '@/components/filters/filters'
import type { ListRow } from '@/components/list/fields/types'
import type { ListFetcher } from '@/composables/useResourceList'

export interface RecordSource<R extends ListRow, F extends ListFilters> {
  /** Absent on a chart-only screen, whose ChartView has its own `fetch-groups`. */
  fetchPage?: ListFetcher<R, F>
  /** The filter declaration, keyed by the query parameter: see useFilter. */
  filterFields: FilterFields
  /**
   * The filter the search box writes, when it is not `search` -- an endpoint
   * whose free-text filter is `name`. Part of the declaration: the bar's box
   * and the badge's count must agree on it (see useFilter's `searchKey`).
   */
  searchKey?: string
  /**
   * What the screen fixes and the user cannot change -- the account of an
   * account's movements. Here rather than on each view and on the container:
   * the view sends it and the container's "Select all" carries it, and two
   * copies of it are a "Select all" acting beyond the list waiting to happen.
   */
  domain?: ListFilters
  /** The initial sort; the backend's own default ordering, ideally. */
  sortField?: string | null
  sortOrder?: 1 | -1
  /** What the backend accepts in `?ordering=`. */
  sortable?: readonly string[]
  /**
   * Keys asked for whatever the view draws: what the ACTIONS read -- the
   * number a delete confirmation quotes, the file a download needs. Merged
   * with a view's own `extra-fields`, never replaced by them.
   */
  extraFields?: readonly string[]
  /** A table row's buttons, a card's "⋮": see actions.ts. */
  recordActions?: readonly ActionEntry<R>[]
  /** The cog of the container's selection bar, over a `selectable` view. */
  selectionActions?: readonly SelectionEntry<F>[]
  /**
   * The buttons beside ONE record's form, drawn by a RecordEditor. A list of
   * its own, free to differ from `recordActions`: the same constants listed
   * again where they belong (`DELETE` in both), a bulk action adapted with
   * `forRecord`. Typed on `object`: the form holds the DETAIL, not the row,
   * and an `interface` detail has no index signature.
   */
  formActions?: readonly ActionEntry<object>[]
}

/** Only an identity, so `R` and `F` are inferred once, where it is declared. */
export function defineRecordSource<R extends ListRow, F extends ListFilters>(
  source: RecordSource<R, F>,
): RecordSource<R, F> {
  return source
}

/** What a view was handed outside its source: every key optional. */
export type ExplicitSettings<R extends ListRow, F extends ListFilters> = Partial<
  Omit<RecordSource<R, F>, 'filterFields' | 'domain' | 'searchKey' | 'selectionActions'>
>

/** What a view runs on once its source and its own props are merged. */
export interface SourceSettings<R extends ListRow, F extends ListFilters> {
  fetchPage: ListFetcher<R, F>
  sortField: string | null
  sortOrder: 1 | -1
  sortable: readonly string[] | undefined
  extraFields: readonly string[]
  recordActions: readonly ActionEntry<R>[]
}

/**
 * A view's settings: what its own props say, else what its source says, else
 * the default -- the prop WINS, so a view can still sort its cards apart from
 * the table. `null` counts as unsaid, like `undefined`: a prop left at its
 * default cannot be told from one set to it.
 *
 * `extraFields` is the exception, MERGED: the source's are what its actions
 * read, the view's what its slots read, and dropping either blanks something.
 *
 * Throws without a `fetchPage` from either: a list that can fetch nothing is
 * a programming error, better loud at mount than an empty table forever.
 */
export function resolveSource<R extends ListRow, F extends ListFilters>(
  source: RecordSource<R, F> | undefined,
  explicit: ExplicitSettings<R, F>,
): SourceSettings<R, F> {
  const fetchPage = explicit.fetchPage ?? source?.fetchPage
  if (!fetchPage) throw new Error('A record view needs a `fetch-page` or a `source`.')
  return {
    fetchPage,
    sortField: explicit.sortField ?? source?.sortField ?? null,
    sortOrder: explicit.sortOrder ?? source?.sortOrder ?? 1,
    sortable: explicit.sortable ?? source?.sortable,
    extraFields: [...new Set([...(source?.extraFields ?? []), ...(explicit.extraFields ?? [])])],
    recordActions: explicit.recordActions ?? source?.recordActions ?? [],
  }
}
