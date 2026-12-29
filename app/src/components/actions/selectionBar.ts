/*
 * The decisions of <SelectionBar> and of the views drawing it, with no
 * dependency on Vue.
 *
 * The bar replaces a list's filter bar while records are selected: a counter
 * that clears the selection, and a cog listing the view's selection actions.
 * What it shows and what an entry is handed would otherwise be written twice,
 * in <ListView> and in <CardView>, free to drift -- one of them handing an
 * action the ids of the current page only, say.
 */

import type { MenuItem } from 'primevue/menuitem'

import {
  isSeparator,
  visibleSelectionActions,
  type SelectionAction,
  type SelectionEntry,
  type SelectionFilter,
} from './actions'

/**
 * The filter an action is handed: EVERY selected id, those of other pages
 * included -- list/selection.ts keeps them across pages, and the counter
 * announced that many. A copy: the action must not hold the view's own array.
 */
export function selectionFilter(ids: readonly (string | number)[]): SelectionFilter {
  return { id: ids.map(String) }
}

/** The counter's text. */
export function selectionLabel(count: number): string {
  return `${count} selected`
}

/**
 * The cog's entries, as PrimeVue menu items. All of them are DISABLED while
 * an action runs: the runner would skip a second one anyway, and an entry
 * that does nothing when clicked reads as broken.
 *
 * `execute` is the view's: it runs the action through its `useActionRunner`,
 * on the selection as it stands when the entry is clicked.
 */
export function selectionMenuItems(
  entries: readonly SelectionEntry[],
  can: (permission: string) => boolean,
  busy: boolean,
  execute: (action: SelectionAction) => void,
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
