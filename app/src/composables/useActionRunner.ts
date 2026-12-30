/**
 * Runs actions for the components drawing them -- FormView, CardView,
 * ListView, RecordBrowser's selection bar -- and holds what every one of them
 * draws around a run: which action is busy, and the refusal to show.
 *
 * Without it each of them would re-implement the same four steps (confirm,
 * busy flag, error message, follow-up) and they would drift like the form
 * banners did before <FormView>. What differs -- re-seeding a form, reloading a
 * page of cards -- is left to the caller, which reads the outcome.
 *
 * ONE action at a time: a second click while one runs is ignored rather than
 * queued or raced. Two runs on the same record have no meaningful order, and
 * the components disable their controls meanwhile anyway. That is also why
 * there is no race ticket here, unlike `useResourceList`: no response can
 * land after a newer one.
 *
 * Like every composable, it imports no `resources/` module: the work is the
 * action's own `run`.
 */

import { useConfirm } from 'primevue/useconfirm'
import { onScopeDispose, ref, type Ref } from 'vue'

import { ApiError, NON_FIELD } from '@/api/client'
import { ActionCancelled, type Confirmation } from '@/components/actions/actions'

/** Resolves true when the user accepts. Injected by the spec, which has no
    app to provide PrimeVue's confirmation service. */
export type AskConfirmation = (confirm: Confirmation) => Promise<boolean>

/**
 * What the runner needs of an action: a `RecordAction<R>` (handed `R[]`) or a
 * `SelectionAction` (handed a filter). Structural, so both fit without the
 * runner knowing either -- what `run` is handed is the caller's business.
 */
export interface RunnableAction<I, R> {
  key: string
  label: string
  /** A function when the question names what the action is handed. */
  confirm?: Confirmation | ((input: I) => Confirmation)
  run(input: I): Promise<R | void> | R | void
}

export interface ActionRunnerOptions {
  /**
   * The label of a field, for a component with no field to put a refusal on
   * -- ListView, CardView, RecordBrowser's selection bar. Given, a refusal keyed by field
   * names its fields in the banner (`Name, Date: Required to confirm the
   * expense.`); absent -- a form, whose fields show their own message -- the
   * banner keeps the bare message.
   */
  labelOf?: (field: string) => string
}

/** A public API name as a reader would say it: `amount_subtotal` -> `Amount subtotal`. */
export function humanizeField(name: string): string {
  const words = name.replace(/_+/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * One sentence per distinct message, naming the fields it was given for, in
 * the order the backend listed them.
 *
 * The backend refuses a bulk confirm with the SAME message on every missing
 * field: joined as they came, the banner read "Required to confirm the
 * expense." four times and named none of them -- the one thing a list, with
 * no field to highlight, has to say.
 */
export function namedRefusal(
  fields: Record<string, string>,
  labelOf: (field: string) => string,
): string {
  const byMessage = new Map<string, string[]>()
  for (const [field, message] of Object.entries(fields)) {
    const labels = byMessage.get(message) ?? []
    labels.push(labelOf(field))
    byMessage.set(message, labels)
  }
  return [...byMessage].map(([message, labels]) => `${labels.join(', ')}: ${message}`).join(' ')
}

export type ActionOutcome<R> =
  | { status: 'done'; result: R | void }
  /** Declined, another action already running, or the component gone. */
  | { status: 'skipped' }
  | { status: 'failed' }

export interface ActionRunner {
  /** The `key` of the action running, or null. */
  running: Ref<string | null>
  /** The last refusal, for the banner of the component running it. Cleared by the next run. */
  error: Ref<string | null>
  /**
   * The per-field messages of that refusal, keyed by the public field name --
   * `NON_FIELD` left out, it is the banner's. A form puts them on its fields
   * (an action refused for a missing date highlights the date); a card or a
   * list has no field to put them on and shows the banner alone. A new object
   * on every write, cleared by the next run.
   */
  fieldErrors: Ref<Record<string, string>>
  /** An EMPTY array of records is skipped: there is nothing to act on. */
  execute<I, R>(action: RunnableAction<I, R>, input: I): Promise<ActionOutcome<R>>
}

/** PrimeVue's confirm dialog -- mounted once, in AdminLayout -- as a promise. */
function confirmDialog(): AskConfirmation {
  const confirm = useConfirm()
  return ({ header, message, accept, danger }) =>
    new Promise((resolve) => {
      confirm.require({
        header,
        message,
        icon: 'pi pi-exclamation-triangle',
        rejectProps: { label: 'Cancel', severity: 'secondary', text: true },
        acceptProps: { label: accept ?? 'Confirm', severity: danger ? 'danger' : undefined },
        accept: () => resolve(true),
        reject: () => resolve(false),
        // Escape or the cross: neither accept nor reject would fire, and the
        // run would wait forever.
        onHide: () => resolve(false),
      })
    })
}

export function useActionRunner(
  ask: AskConfirmation = confirmDialog(),
  options: ActionRunnerOptions = {},
): ActionRunner {
  const running = ref<string | null>(null)
  const error = ref<string | null>(null)
  const fieldErrors = ref<Record<string, string>>({})

  // A run outliving its component -- the Dialog closed mid-request -- must not
  // have its follow-up (a re-seed, a reload) act on a torn-down view.
  let disposed = false
  onScopeDispose(() => {
    disposed = true
  })

  async function execute<I, R>(action: RunnableAction<I, R>, input: I): Promise<ActionOutcome<R>> {
    if (running.value !== null || (Array.isArray(input) && !input.length)) {
      return { status: 'skipped' }
    }

    error.value = null
    fieldErrors.value = {}
    const confirmation =
      typeof action.confirm === 'function' ? action.confirm(input) : action.confirm
    if (confirmation && !(await ask(confirmation))) return { status: 'skipped' }
    // Checked again: a second action may have started while the dialog was up.
    if (running.value !== null || disposed) return { status: 'skipped' }

    running.value = action.key
    try {
      const result = await action.run(input)
      return disposed ? { status: 'skipped' } : { status: 'done', result }
    } catch (caught) {
      // Backed out of, in a Dialog of the action's own: no refusal to show.
      if (disposed || caught instanceof ActionCancelled) return { status: 'skipped' }
      const byField =
        caught instanceof ApiError && caught.fields
          ? Object.fromEntries(
              Object.entries(caught.fields).filter(([name]) => name !== NON_FIELD),
            )
          : {}
      // `__all__` carries what the backend could not attach to a field. The
      // banner still reads every field message when there is none: a list or
      // a grid without fields -- or a form without THAT field -- has nowhere
      // else to show it, and names the fields (`labelOf`).
      if (!(caught instanceof ApiError)) error.value = `Could not run “${action.label}”.`
      else if (caught.fields?.[NON_FIELD]) error.value = caught.fields[NON_FIELD]
      else if (options.labelOf && Object.keys(byField).length) {
        error.value = namedRefusal(byField, options.labelOf)
      } else error.value = caught.message
      fieldErrors.value = byField
      return { status: 'failed' }
    } finally {
      running.value = null
    }
  }

  return { running, error, fieldErrors, execute }
}
