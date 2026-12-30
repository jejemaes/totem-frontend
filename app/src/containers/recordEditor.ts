/*
 * What RecordEditor.vue decides, with no dependency on Vue.
 */

/**
 * What the editor does once an action SUCCEEDED, in this order:
 *
 * - `leave`: the record no longer exists (`removes`, a delete) -- the page goes
 *   back to its list; a reload would ask for a record that is gone;
 * - `replace`: the action answered the stored record -- the form re-seeds from
 *   it, with no request and no skeleton;
 * - `reload`: the action changed it without answering it (`reload`);
 * - `stay`: it changed nothing the form shows -- it opened a Dialog.
 */
export type AfterRun = 'leave' | 'replace' | 'reload' | 'stay'

export function afterRun(
  action: { removes?: boolean; reload?: boolean },
  result: unknown,
): AfterRun {
  if (action.removes) return 'leave'
  if (result !== null && typeof result === 'object') return 'replace'
  return action.reload ? 'reload' : 'stay'
}

/**
 * Whether leaving now must ask "Discard your changes?": an edit is unsaved,
 * and the navigation is not one of OURS -- the way out after a delete
 * (`leaving`, set before it starts), or the redirect a create starts to the new
 * record's route (the draft still differs from the blank form it was typed
 * into, but it is stored).
 */
export function confirmsLeave(state: {
  dirty: boolean
  leaving: boolean
  isNew: boolean
  saved: 'create' | 'edit' | null
}): boolean {
  if (!state.dirty || state.leaving) return false
  return !(state.isNew && state.saved === 'create')
}
