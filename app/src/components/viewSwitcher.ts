/*
 * The `?view_type=` contract of a page offering several views of one resource,
 * with no dependency on Vue nor on the router.
 *
 * Read from a URL, so hostile input arrives here: a stale link, a hand-edited
 * `?view_type=kanban`, a repeated key. Each must land on a view that exists
 * rather than on a page with nothing mounted.
 */

import type { QueryLike } from '@/api/list'

export type ViewType = 'list' | 'card' | 'chart'

/**
 * Every view type, in the switcher's order. NOT a page's default: each page
 * passes the views it actually has, to the switcher AND to viewTypeFromQuery --
 * a page falling back to this list would accept `?view_type=card` with no card
 * view to mount.
 */
export const VIEW_TYPES: readonly ViewType[] = ['list', 'card', 'chart']

/** The query-string key. Shared by every page, so a link reads the same everywhere. */
export const VIEW_TYPE_KEY = 'view_type'

/** The view a query string asks for, among those offered; the first one otherwise. */
export function viewTypeFromQuery(
  query: QueryLike,
  offered: readonly ViewType[] = VIEW_TYPES,
): ViewType {
  const raw = query[VIEW_TYPE_KEY]
  const value = Array.isArray(raw) ? raw[0] : raw
  return offered.find((view) => view === value) ?? offered[0]
}

/** What a switch drops: the two views page by different sizes (10 rows, 12 cards). */
const PAGE_KEYS: readonly string[] = ['page', 'page_size']

/**
 * The query string after a switch to `view`: everything kept -- the filters
 * and the ordering above all -- but the page, back to the first.
 *
 * Page 3 of the table is no particular page of the cards, and a page kept
 * across a chart (which has none) would bring the table back on a page the
 * user left long ago. The selection goes too, but that is the container's:
 * it is no key of the URL.
 */
export function viewTypeQuery(query: QueryLike, view: ViewType): QueryLike {
  const kept = Object.fromEntries(
    Object.entries(query).filter(([key]) => !PAGE_KEYS.includes(key)),
  )
  return { ...kept, [VIEW_TYPE_KEY]: view }
}
