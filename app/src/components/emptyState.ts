/*
 * What an empty list or card grid says, with no dependency on Vue.
 *
 * Three cases, in this order: a search that matched nothing, filters that
 * matched nothing, and a resource with no record at all. The order matters --
 * "No expense yet." under an active search tells the user their data is gone,
 * when it is only their query that found nothing.
 */

export interface EmptyMessageInput {
  /** The record, singular and lowercase: `expense`, `menu item`. */
  noun: string
  /** The search box's text, when the list has one. */
  search?: string | null
  /** Some filter other than the search is on. */
  filtered?: boolean
  /** Overrides the "no record at all" sentence (`No movement on this account yet.`). */
  none?: string
}

export function emptyMessage({ noun, search, filtered, none }: EmptyMessageInput): string {
  const query = search?.trim()
  if (query) return `No ${noun} matches “${query}”.`
  if (filtered) return `No ${noun} matches these filters.`
  return none ?? `No ${noun} yet.`
}
