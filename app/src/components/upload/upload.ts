/*
 * The decisions of UploadButton, Vue-free so they are tested.
 */

import { ApiError } from '@/api/client'
import { filesRefusal } from '@/components/form/widget/fileInput'
import type { ToastLink } from '@/components/toastLink'

/** What a button accepts before any request. Every limit absent: none here. */
export interface UploadLimits {
  multiple?: boolean
  maxBytes?: number
  maxCount?: number
}

/**
 * Why a pick is refused before any request, or null.
 *
 * A single-file button counts as `maxCount: 1` -- the native picker already
 * holds it to one, but a refusal stays cheaper than trusting it. The rest is
 * filesRefusal's: the count, then the first file too big, because the
 * backend's `/upload/` routes are all or nothing and answer only once the
 * whole body crossed the wire.
 */
export function uploadRefusal(
  files: readonly { name: string; size: number }[],
  limits: UploadLimits,
): string | null {
  const maxCount = limits.multiple ? limits.maxCount : 1
  return filesRefusal(files, limits.maxBytes, maxCount)
}

/**
 * The body values of one send: the button's `defaults` UNDER the form's, so a
 * field the user filled wins over a default -- and a default the form never
 * shows still reaches the request.
 */
export function uploadValues<V extends object>(
  defaults: Partial<V> | undefined,
  values: Partial<V>,
): V {
  return { ...defaults, ...values } as V
}

/**
 * The sentence for a send with no form to route a 422 to: the backend's own
 * words -- ApiError already joins the per-field messages of a 422, and the
 * 502 / 503 of an OCR route carry a readable `detail` -- else a generic one.
 */
export function uploadFailureMessage(error: unknown): string {
  if (error instanceof ApiError && error.message) return error.message
  return 'The files could not be uploaded.'
}

/** The route names of what an upload created: its list, and its edit form. */
export interface UploadedRoutes {
  list: string
  /** Its param must be `:id`. */
  form: string
}

/** A route location, structurally: this module stays router-free. */
export type UploadedLocation = ToastLink['to']

/**
 * Where the records of a batch are: ONE opens its form; several, the list
 * narrowed to them through the backend's own `?id=a,b` filter -- a link that
 * still describes them once the list was re-sorted, re-filtered or reloaded,
 * unlike "the first rows of the newest-first default order". Null for none.
 */
export function uploadedLocation(
  ids: readonly string[],
  routes: UploadedRoutes,
): UploadedLocation | null {
  if (!ids.length) return null
  if (ids.length === 1) return { name: routes.form, params: { id: ids[0]! } }
  return { name: routes.list, query: { id: ids.join(',') } }
}

/** "1 file uploaded." / "3 files uploaded." */
export function uploadedSummary(count: number): string {
  return `${count} file${count === 1 ? '' : 's'} uploaded.`
}

/**
 * The toast of a batch sent: the count, and a link to what it created -- see
 * uploadedLocation. Long-lived, since it carries a link, but not sticky: a
 * stack of forgotten toasts would hide the page's own buttons.
 */
export function uploadedToast(
  ids: readonly string[],
  routes: UploadedRoutes,
): { severity: 'success'; summary: string; life: number; data?: ToastLink } {
  const to = uploadedLocation(ids, routes)
  const toast = { severity: 'success' as const, summary: uploadedSummary(ids.length), life: 8000 }
  if (!to) return toast
  return { ...toast, data: { to, label: ids.length === 1 ? 'Open it' : 'Show them' } }
}
