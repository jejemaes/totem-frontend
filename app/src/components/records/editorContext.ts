/*
 * RECORD_EDITOR: what a form lends the RecordEditor around it -- the single
 * record counterpart of RECORD_BROWSER (context.ts).
 *
 * The editor draws what surrounds ONE record and is not the form: its
 * actions, their runner and banner, Delete, the record pager, the breadcrumbs
 * and the leave confirmation. It needs the form's state to do so -- the record
 * as STORED, whether an edit is unsaved, whether it is a create -- and a way to
 * act back on it: re-seed from the record an action answered, reload, put a
 * refusal on its fields.
 *
 * provide/inject, as RECORD_BROWSER, for the same reason: the page writes the
 * editor's slot, the editor cannot hand that content props, and gets no ref
 * on it. OPTIONAL on the form's side: a form mounted alone -- in a Dialog --
 * draws its own Delete and has no actions, pager or leave confirmation.
 */

import type { InjectionKey, Ref } from 'vue'

export interface RecordFormHandle {
  /** The record as last loaded or saved, WHOLE -- never the draft. */
  record: Readonly<Ref<Readonly<Record<string, unknown>> | null>>
  isNew: Readonly<Ref<boolean>>
  /** An edit is unsaved: <Form>'s own `dirty`, or a detached widget's. */
  dirty: Readonly<Ref<boolean>>
  /** A save is under way: no action meanwhile. */
  saving: Readonly<Ref<boolean>>
  /** What the last save did: a create's redirect must not ask "Discard?". */
  saved: Readonly<Ref<'create' | 'edit' | null>>
  /** The form's title: the breadcrumbs' last step. */
  title: Readonly<Ref<string>>
  /** An action answered the stored record: re-seed from it, no request. */
  replace(record: Readonly<Record<string, unknown>>): void
  reload(): Promise<void>
  /** A refusal keyed by field, onto the form's fields -- a new object each time. */
  setFieldErrors(errors: Record<string, string>): void
}

export interface RecordEditorContext {
  /** Called by the form once mounted; the returned function detaches it. */
  attach(handle: RecordFormHandle): () => void
}

export const RECORD_EDITOR: InjectionKey<RecordEditorContext> = Symbol('RECORD_EDITOR')
