/*
 * What a record action IS, and which ones a screen shows -- with no dependency
 * on Vue.
 *
 * One declaration serves every component that acts on records it HOLDS: the
 * "⋮" menu of a card (CardView), a list row's buttons (ListView) and the
 * column of buttons beside a form (FormView). They used to be one type per
 * component -- `CardMenuItem` first -- and an action such as
 * "Archive" would have been declared once per screen it appears on, each copy
 * free to forget the permission or the state the others check.
 *
 * The bar over a list's or a card grid's SELECTION (RecordBrowser's) declares a
 * `SelectionAction` instead, handed a FILTER rather than records: a selection
 * spans pages, and the records of a page never shown were never loaded -- no
 * `condition` can be asked of them, no array of them can be built. A filter
 * is also what the backend's bulk routes take (`POST /expenses/confirm/` reads
 * the list's own filter schema), and the only way to say "every record
 * matching the search", which no list of ids can.
 *
 * Only the DECLARATION is shared here. How an action is drawn (a menu entry, a
 * button) and what happens around its run (a busy flag, a refusal, a reload)
 * belong to the component drawing it and to `useActionRunner`.
 */

import type { ListFilters } from '@/api/list'

/**
 * Asked before running, through the app's one confirm dialog. `accept` names
 * its button ("Delete" rather than "Confirm") and `danger` paints it red: a
 * destructive action's last click should look like one.
 */
export interface Confirmation {
  header: string
  message: string
  accept?: string
  danger?: boolean
}

/**
 * `(records: R[]) => Confirmation`, but read off a METHOD, whose parameters
 * TypeScript checks bivariantly -- like `condition` and `run`. A plain
 * function type would make a `RecordAction<ExpenseDetail>` unassignable to
 * the `ActionEntry<object>` that <FormView> takes.
 */
type ConfirmationFor<R> = { bivariant(records: R[]): Confirmation }['bivariant']

/** What every action declares, whatever it is handed. */
interface ActionBase {
  /** Unique within its list: the busy button, the rendering key. */
  key: string
  label: string
  /** A primeicons class, `pi pi-send`: the icon convention of the whole app. */
  icon?: string
  /** A PrimeVue button severity. None is the primary colour. */
  severity?: 'secondary' | 'success' | 'info' | 'warn' | 'danger' | 'contrast'
  /** The scope it needs; hidden without it. Cosmetic: the backend re-checks. */
  permission?: string
  /**
   * The list, the grid or the form reloads its records once the run succeeds.
   * OFF by default: an action that opens a Dialog or downloads a file changed
   * nothing, and a reload would flash a form's skeleton for it.
   */
  reload?: boolean
}

/**
 * One action on records.
 *
 * `run` is ALWAYS handed an array -- `[record]` from a form or a card -- so
 * the same declaration works in both. An action written for one record is
 * never run on several unless it says `multi`.
 */
export interface RecordAction<R = Record<string, unknown>> extends ActionBase {
  /**
   * Asked before running. A function when the question names the record --
   * "“EXP/2026/0042” will be deleted" -- handed what `run` will be.
   */
  confirm?: Confirmation | ConfirmationFor<R>
  /**
   * Hides the action for a record when false -- its state, a flag. Asked of
   * the STORED record, never of a form's unsaved draft: "Publish" must not
   * appear because a field was typed into. On a selection, every record must
   * pass.
   */
  condition?(record: R): boolean
  /**
   * Offered on a selection of several records. OFF by default: an action that
   * opts in has been written for a set, the others would run 50 times what
   * was meant for one.
   */
  multi?: boolean
  /**
   * The record no longer exists once the run succeeds -- a delete. A list or a
   * card grid reloads its page, as for `reload`; a RecordEditor LEAVES the
   * record (`deleted`), where a reload would ask for a record that is gone.
   * Hence one `deleteAction` for a row, a card and a form.
   */
  removes?: boolean
  /**
   * Does the work. A record it resolves to is the stored record after it: a
   * form re-seeds from it without a request, a card grid reloads its page.
   */
  run(records: R[]): Promise<R | void> | R | void
}

/** A rule between two groups of a menu. A menu concern only, hence kept out
    of `RecordAction`: a button column has nothing to separate. */
export interface ActionSeparator {
  separator: true
}

export type ActionEntry<R = Record<string, unknown>> = RecordAction<R> | ActionSeparator

/**
 * One action on a list's selection: the cog of the selection bar.
 *
 * `run` is handed the selection as the LIST'S OWN FILTER TYPE `F` -- the
 * request's shape, ready for `bodyFilters` -- built by RecordBrowser
 * (actions/selectionBar.ts) from the criteria that make up the list:
 *
 * - its DOMAIN, the filters the screen fixed and the user cannot change (the
 *   account of an account's movements) -- ALWAYS there;
 * - rows checked one by one: their ids, the backend's multi-valued `id`
 *   filter (`MultiValue`, core/api/filters.py) every list route declares;
 * - "Select all": instead of ids, the filters the list's requests carry --
 *   the search and the Filters dialog, whether typed or restored from the URL.
 *
 * No `condition`: it would have to be asked of records never loaded. An
 * action that only applies to some states is offered anyway, and the backend
 * refuses the set -- all or nothing, a 422 naming the record refused, shown in
 * RecordBrowser's banner. No answered record either: a page of them is reloaded
 * through `reload`.
 */
export interface SelectionAction<F extends ListFilters = ListFilters> extends ActionBase {
  /** Static: there is no record to name, only a filter. */
  confirm?: Confirmation
  run(filter: F): Promise<void> | void
}

export type SelectionEntry<F extends ListFilters = ListFilters> = SelectionAction<F> | ActionSeparator

/**
 * Thrown by a `run` the user backed out of -- a Dialog closed with Cancel: the
 * run is SKIPPED, not failed (see useActionRunner).
 *
 * Without it, an action that waits on a Dialog had two bad ways out: resolve,
 * and RecordBrowser cleared the selection and reloaded for a move nobody
 * made; or reject, and the banner showed a refusal nobody gave.
 */
export class ActionCancelled extends Error {
  constructor() {
    super('Cancelled.')
    this.name = 'ActionCancelled'
  }
}

export function isSeparator<A extends object>(entry: A | ActionSeparator): entry is ActionSeparator {
  return 'separator' in entry && entry.separator === true
}

/**
 * The entries `keep` accepts, in their declared order, with the separators
 * left with nothing to separate -- leading, trailing, or doubled once a
 * conditional entry is gone -- dropped: a menu opening on a rule reads as
 * broken.
 */
function keepEntries<A extends object>(
  entries: readonly (A | ActionSeparator)[],
  keep: (entry: A) => boolean,
): (A | ActionSeparator)[] {
  const result: (A | ActionSeparator)[] = []
  for (const entry of entries) {
    if (isSeparator(entry)) {
      if (result.length && !isSeparator(result[result.length - 1])) result.push(entry)
      continue
    }
    if (keep(entry)) result.push(entry)
  }
  if (result.length && isSeparator(result[result.length - 1])) result.pop()
  return result
}

/**
 * The entries to show for `records`, in their declared order.
 *
 * An action is hidden on an empty set, on several records unless `multi`,
 * without its permission, or when one record fails its condition. Orphaned
 * separators are dropped (`keepEntries`).
 *
 * `can` is a callback rather than an import of `@/auth/permissions`, which
 * would pull the Pinia store into a module tested without one.
 */
export function visibleActions<R>(
  entries: readonly ActionEntry<R>[],
  records: readonly R[],
  can: (permission: string) => boolean,
): ActionEntry<R>[] {
  if (!records.length) return []

  return keepEntries<RecordAction<R>>(entries, (entry) => {
    if (records.length > 1 && !entry.multi) return false
    if (entry.permission !== undefined && !can(entry.permission)) return false
    const condition = entry.condition
    return !condition || records.every((record) => condition(record))
  })
}

/**
 * The entries of a selection bar's cog: its permission is the only thing a
 * selection action can be hidden by -- see `SelectionAction`.
 */
export function visibleSelectionActions<F extends ListFilters>(
  entries: readonly SelectionEntry<F>[],
  can: (permission: string) => boolean,
): SelectionEntry<F>[] {
  return keepEntries<SelectionAction<F>>(
    entries,
    (entry) => entry.permission === undefined || can(entry.permission),
  )
}

/** `visibleActions` without the separators: a button column draws none. */
export function visibleButtons<R>(
  actions: readonly ActionEntry<R>[],
  records: readonly R[],
  can: (permission: string) => boolean,
): RecordAction<R>[] {
  return visibleActions(actions, records, can).filter(
    (entry): entry is RecordAction<R> => !isSeparator(entry),
  )
}

/**
 * The trash of a list row or a card's "⋮", as a record action: the
 * confirmation quoting the record, the request, the reload.
 *
 * Every list view used to carry its own `remove()` and `deleteError` around a
 * <DeleteButton> -- the same fifteen lines but for the endpoint and two
 * sentences, and as many chances to forget the reload or swallow the refusal.
 * The refusal ("this account still holds movements") now lands in the list's
 * or the card grid's banner, as-is: the backend names the reason better.
 *
 * A form's too, under a RecordEditor: `removes` makes the editor leave the
 * record once it is gone, where a list reloads its page. One record at a time
 * (`multi` off): a bulk delete is a selection action, sent as a filter to a
 * route made for it.
 */
export function deleteAction<R>(options: {
  /** The request. Its refusal is the banner's. */
  remove(record: R): Promise<unknown>
  /** The confirmation's title, a question: "Delete this expense?". */
  header: string
  /** What the deletion takes with it, named: "“EXP/0042” will be deleted, with its file." */
  message(record: R): string
  permission?: string
  condition?(record: R): boolean
}): RecordAction<R> {
  return {
    key: 'delete',
    label: 'Delete',
    icon: 'pi pi-trash',
    severity: 'danger',
    permission: options.permission,
    condition: options.condition,
    confirm: ([record]) => ({
      header: options.header,
      message: options.message(record),
      accept: 'Delete',
      danger: true,
    }),
    // Gone: a list fetches its page again, its count with it; an editor leaves.
    removes: true,
    async run([record]: R[]): Promise<void> {
      await options.remove(record)
    },
  }
}

/**
 * A bulk action on ONE record -- what a form offers of a list's selection
 * actions, declared once in the source (`forRecord(CONFIRM, …)` in its
 * `formActions`):
 *
 * - handed `{ id: [record.id] }`, the filter the backend's bulk route takes for
 *   one record, the same shape a selection of one sends;
 * - given the `condition` a selection action cannot have -- its records were
 *   never all loaded, this one is: "Confirm" only on a draft;
 * - and answering the record READ AGAIN (`reread`): a bulk route answers 204,
 *   and the form re-seeds from what the backend stored, with no skeleton.
 *
 * Its label, icon, severity and permission are the bulk action's: one
 * declaration, two places, no copy to drift. Its confirmation too, unless
 * `confirm` says it of ONE record -- "Reset these expenses?" over a form
 * showing one would read wrong.
 */
export function forRecord<R extends { id: string }, F extends ListFilters>(
  action: SelectionAction<F>,
  options: {
    condition?: (record: R) => boolean
    reread: (id: string) => Promise<R>
    confirm?: Confirmation
  },
): RecordAction<R> {
  return {
    key: action.key,
    label: action.label,
    icon: action.icon,
    severity: action.severity,
    permission: action.permission,
    confirm: options.confirm ?? action.confirm,
    condition: options.condition,
    async run([record]: R[]): Promise<R> {
      // Cast: `F` may not declare `id`, but every list route of the backend does.
      await action.run({ id: [record.id] } as unknown as F)
      return options.reread(record.id)
    },
  }
}
