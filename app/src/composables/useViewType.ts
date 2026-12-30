/**
 * The `?view_type=` of a page offering several views of one resource: which
 * one is shown, and the switch to another.
 *
 * Every switchable page used to carry the same three things -- the computed
 * read, a `router.replace` dropping the page, the comment explaining why --
 * and AccountMovementsPage had already drifted, keeping the page the others
 * dropped. The rules live in viewSwitcher.ts, Vue-free and with a spec.
 *
 * `replace`, like every other key of this query string: a switch is not a
 * place to go Back to.
 */

import { computed, type ComputedRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { viewTypeFromQuery, viewTypeQuery, type ViewType } from '@/components/viewSwitcher'

export interface ViewTypeState {
  /** The view the route asks for, among `offered`; the first one otherwise. */
  viewType: ComputedRef<ViewType>
  setViewType(view: ViewType): void
}

/** `offered` is the page's OWN views, in the switcher's order: the first is its default. */
export function useViewType(offered: readonly ViewType[]): ViewTypeState {
  const route = useRoute()
  const router = useRouter()

  const viewType = computed<ViewType>(() => viewTypeFromQuery(route.query, offered))

  function setViewType(view: ViewType): void {
    void router.replace({ query: viewTypeQuery(route.query, view) })
  }

  return { viewType, setViewType }
}
