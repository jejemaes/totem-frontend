/*
 * The decisions of <SelectionBar> and of the views drawing it, with no
 * dependency on Vue.
 *
 * The bar replaces a list's filter bar while records are selected: a counter
 * that clears the selection, a "Select all" offering every record of the
 * list, and a cog listing the view's selection actions. What it shows and what
 * an entry is handed would otherwise be written twice, in <ListView> and in
 * <CardView>, free to drift -- one of them forgetting the list's domain, say,
 * and an action meant for one account's movements running on every account's.
 */

import type { MenuItem } from 'primevue/menuitem'

import type { ListFilters } from '@/api/list'

import {
  isSeparator,
  visibleSelectionActions,
  type SelectionAction,
  type SelectionEntry,
} from './actions'

/**
 * What is selected: rows picked one by one (`ids`, kept across pages by
 * list/selection.ts), or -- `all` -- every record of the list, ids unknown:
 * the pages never shown were never loaded.
 */
export interface SelectionState {
  all: boolean
  ids: readonly (string | number)[]
}

/**
 * The filter an action is handed -- see `SelectionAction` for the three
 * criteria it is made of.
 *
 * `requestFilters` is the list's own snapshot (useResourceList's
 * `requestFilters()`), domain included: on "Select all" it IS the selection,
 * so the action acts on exactly what the list would page through -- nothing
 * the user filtered out, nothing outside the domain. On rows picked one by one,
 * their ids replace the user's filters -- a search typed after a pick must not
 * drop it -- but the `domain` stays, the one criterion never up to the user.
 *
 * A NEW object either way: the action must not hold the list's own.
 */
export function selectionFilter<F extends ListFilters>(
  selection: SelectionState,
  requestFilters: F,
  domain: ListFilters = {},
): F {
  if (selection.all) return { ...requestFilters }
  // Cast: `F` may not declare `id`, but every list route of the backend does.
  return { ...domain, id: selection.ids.map(String) } as unknown as F
}

/** How many records the selection holds: every one of the list on "all". */
export function selectionCount(selection: SelectionState, total: number): number {
  return selection.all ? total : selection.ids.length
}

/** The counter's text. */
export function selectionLabel(selection: SelectionState, total: number): string {
  const count = selectionCount(selection, total)
  return selection.all ? `All ${count} selected` : `${count} selected`
}

/**
 * The size "Select all" offers, or null when there is nothing more to take:
 * already all, or every record already picked by hand.
 */
export function selectAllOffer(selection: SelectionState, total: number): number | null {
  return !selection.all && selection.ids.length < total ? total : null
}

/**
 * The cog's entries, as PrimeVue menu items. All of them are DISABLED while
 * an action runs: the runner would skip a second one anyway, and an entry
 * that does nothing when clicked reads as broken.
 *
 * `execute` is the view's: it runs the action through its `useActionRunner`,
 * on the selection as it stands when the entry is clicked.
 */
export function selectionMenuItems<F extends ListFilters>(
  entries: readonly SelectionEntry<F>[],
  can: (permission: string) => boolean,
  busy: boolean,
  execute: (action: SelectionAction<F>) => void,
): MenuItem[] {
  return visibleSelectionActions(entries, can).map((entry) =>
    isSeparator(entry)
      ? { separator: true }
      : {
          label: entry.label,
          icon: entry.icon,
          disabled: busy,
          command: () => execute(entry),
        },
  )
}
