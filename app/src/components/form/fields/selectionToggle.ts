/*
 * The decisions behind SelectionToggleField, with no dependency on Vue.
 *
 * A row of buttons, one per choice, instead of a dropdown: for a short list
 * (two to four choices) whose every option deserves to be seen at once -- an
 * invoice or a receipt. Kept apart, like booleanToggle.ts, because both traps
 * here are invisible until a user hits them:
 *
 * - PrimeVue's SelectButton emits `null` when the ACTIVE button is clicked
 *   again, even with `allow-empty` false in some versions (see FieldSwitch). A
 *   filled field would then be emptied by a click meant to confirm it.
 * - A value outside the choices -- a choice the backend grew, a stale default
 *   -- must light no button rather than one picked by accident.
 */

import type { FieldValue, SelectionChoice } from './types'

/** The value whose button is lit, or `null` when none matches. */
export function selectedChoice(
  raw: FieldValue | undefined,
  choices: readonly SelectionChoice[],
): string | number | null {
  const match = choices.find((choice) => choice.value === raw)
  return match ? match.value : null
}

/**
 * What a click on the SelectButton should emit, or `undefined` to emit
 * nothing: the `null` of a re-click on the active button, and anything that is
 * not one of the choices, are dropped -- a button row has no "unset" to show.
 */
export function pickedChoice(
  next: unknown,
  choices: readonly SelectionChoice[],
): string | number | undefined {
  return choices.find((choice) => choice.value === next)?.value
}
