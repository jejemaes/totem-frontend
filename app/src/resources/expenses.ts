/**
 * /api/v1/accounting/expenses/ -- what we spend: what we owe a supplier for its
 * invoice or a receipt, booked on one of our accounts.
 *
 * A full CRUD resource, each verb behind its own `totem.expense.*` scope, with
 * two shapes worth knowing:
 *
 * - The CREATE is `multipart/form-data`, like a document's: the fields plus an
 *   optional `file_content` part, the original PDF or image. The UPDATE is
 *   JSON and has no file -- the backend could not store a new one through a
 *   queryset update -- so a file is attached at creation or never.
 * - `number` (`EXP/<year>/<sequence>`), `file_mimetype`, `amount_total` (the
 *   subtotal plus the tax, a generated column) and the three paid amounts are
 *   the backend's: in no write schema.
 *
 * The STATUS is in no write schema either: an expense is created a draft --
 * possibly incomplete, a receipt captured before anyone reads it -- and moves
 * only through `confirm/` (draft -> done, books its movement, requires what
 * that movement needs) and `reset/` (done -> draft). Once done, the fields its
 * movement copies are locked until it is reset.
 *
 * The payments of an expense live under it (`/{id}/payments/`), behind the
 * EXPENSE's scopes: reading them is reading the expense, writing them is
 * updating it -- see the payments section below. That route knows only the
 * DONE payments: registered done, cancelled rather than deleted.
 */

import { apiDelete, apiFetch, fetchDefaultValues, patchJson, postJson } from '@/api/client'
import { bodyFilters } from '@/api/groupBy'
import {
  fetchAllPages,
  fetchDisplayNames,
  fetchList,
  type ListQuery,
  type Page,
} from '@/api/list'
import type { RelationRecord } from '@/components/form/fields/many2one'
import type { AccountCategoryRef } from '@/resources/accountCategories'
import type { AccountRef, Amount } from '@/resources/accounts'
import type { ContactRef } from '@/resources/contacts'
import type { CurrencyCode } from '@/resources/currencies'
import type { PaymentRow } from '@/resources/payments'

const PATH = '/accounting/expenses/'

function detailPath(id: string): string {
  return `${PATH}${encodeURIComponent(id)}/`
}

/**
 * The backend's `ExpenseService.MAX_UPLOAD_SIZE`. Also checked in the browser,
 * because the backend's refusal only comes once the whole body has crossed the
 * wire.
 */
export const EXPENSE_MAX_UPLOAD_BYTES = 20 * 1024 * 1024

/** The backend's `ExpenseService.OCR_MAX_FILES`: files per `/upload/` request. */
export const EXPENSE_MAX_UPLOAD_COUNT = 20

/** What the backend accepts as the file: a PDF or an image. A picker hint only. */
export const EXPENSE_FILE_ACCEPT = 'application/pdf,image/*'

/** The backend's `ExpenseStatus`: a draft counts nowhere, a done one is booked. */
export type ExpenseStatus = 'draft' | 'done' | 'cancelled'

export const EXPENSE_STATUS_CHOICES = [
  { value: 'draft', label: 'Draft' },
  { value: 'done', label: 'Done' },
  { value: 'cancelled', label: 'Cancelled' },
] as const satisfies readonly { value: ExpenseStatus; label: string }[]

/** The label of a status, the raw value when the backend grew one unknown here. */
export function expenseStatusLabel(status: unknown): string {
  const choice = EXPENSE_STATUS_CHOICES.find((entry) => entry.value === status)
  return choice?.label ?? (typeof status === 'string' ? status : '')
}

/** The PrimeVue `Tag` severity of a status: done reads green, cancelled red. */
export function expenseStatusSeverity(status: unknown): 'secondary' | 'success' | 'danger' {
  if (status === 'done') return 'success'
  if (status === 'cancelled') return 'danger'
  return 'secondary'
}

/** The backend's `ExpenseType`. Always editable: its movement does not copy it. */
export type ExpenseType = 'invoice' | 'receipt'

export const EXPENSE_TYPE_CHOICES = [
  { value: 'invoice', label: 'Invoice' },
  { value: 'receipt', label: 'Receipt' },
] as const satisfies readonly { value: ExpenseType; label: string }[]

/** The label of a type, the raw value when the backend grew one unknown here. */
export function expenseTypeLabel(type: unknown): string {
  const choice = EXPENSE_TYPE_CHOICES.find((entry) => entry.value === type)
  return choice?.label ?? (typeof type === 'string' ? type : '')
}

/** The backend's `ExpensePaymentStatus`, derived from the done payments. */
export type ExpensePaymentStatus = 'not_paid' | 'partially_paid' | 'paid'

export const EXPENSE_PAYMENT_STATUS_CHOICES = [
  { value: 'not_paid', label: 'Not paid' },
  { value: 'partially_paid', label: 'Partially paid' },
  { value: 'paid', label: 'Paid' },
] as const satisfies readonly { value: ExpensePaymentStatus; label: string }[]

/** The label of a status, the raw value when the backend grew one unknown here. */
export function expensePaymentStatusLabel(status: unknown): string {
  const choice = EXPENSE_PAYMENT_STATUS_CHOICES.find((entry) => entry.value === status)
  return choice?.label ?? (typeof status === 'string' ? status : '')
}

/** The PrimeVue `Tag` severity of a status: paid reads green, not paid red. */
export function expensePaymentStatusSeverity(status: unknown): 'danger' | 'warn' | 'success' {
  if (status === 'paid') return 'success'
  if (status === 'partially_paid') return 'warn'
  return 'danger'
}

/**
 * One expense, as the list and the detail both return it.
 *
 * A `type` and not an `interface`: only type aliases get the implicit index
 * signature that `ListRow` needs. Optimistic, like every row: a column hidden
 * in the cog is not asked for, and its key is then absent.
 */
export type ExpenseRow = {
  /** A ULID. */
  id: string
  /** `EXP/<year>/<sequence>`, assigned at creation. */
  number: string
  /** Changed by the confirm and reset actions only. */
  status: ExpenseStatus
  type: ExpenseType
  /** A label of the user's own, describing the expense. */
  name: string | null
  /** The number of the SUPPLIER's own invoice or receipt. */
  reference: string | null
  /** `YYYY-MM-DD`. Never in the future. Null on an incomplete draft. */
  date: string | null
  due_date: string | null
  /** The supplier who issued it. */
  contact: ContactRef | null
  /** The account its payments are booked on. */
  account: AccountRef | null
  /**
   * The category the movements its payments book are filed under -- then
   * editable on each movement. General, or owned by `account`.
   */
  category: AccountCategoryRef | null
  /** Before tip and tax. Null on an incomplete draft. */
  amount_subtotal: Amount | null
  /** Never null: zero on most receipts. */
  amount_tax: Amount
  /** The subtotal plus the tax, null while the subtotal is. Read-only. */
  amount_total: Amount | null
  currency_code: CurrencyCode
  /** Sum of the DONE payments: a pending one is not money gone yet. */
  amount_paid: Amount | null
  amount_residual: Amount | null
  payment_status: ExpensePaymentStatus | null
  create_date: string
  update_date: string
}

/**
 * The default `?fields=`, which ListView overrides with the visible columns.
 * No `file_content` or `description`: neither has a column.
 */
export const EXPENSE_LIST_FIELDS = [
  'id',
  'number',
  'status',
  'type',
  'name',
  'reference',
  'date',
  'due_date',
  'contact',
  'account',
  'category',
  'amount_subtotal',
  'amount_tax',
  'amount_total',
  'currency_code',
  'amount_paid',
  'amount_residual',
  'payment_status',
  'create_date',
  'update_date',
] as const satisfies readonly (keyof ExpenseRow)[]

/** Fields the backend accepts in `?ordering=`: the paid amounts are stored columns. */
export const EXPENSE_SORTABLE = [
  'number',
  'date',
  'due_date',
  'amount_subtotal',
  'amount_tax',
  'amount_total',
  'amount_paid',
  'amount_residual',
  'create_date',
] as const

/**
 * A `type`, for the implicit index signature `ListFilters` needs. The lists
 * are MultiValues, all declared `allow_null=False` but `category`.
 */
export type ExpenseFilters = {
  /** Matches the number, the name or the reference, case-insensitive. */
  search?: string | null
  /** Expense ids: those only -- what an upload created. */
  id?: string | string[] | null
  contact?: string | string[] | null
  account?: string | string[] | null
  /** `null` among the items keeps the expenses without a category. */
  category?: string | string[] | null
  status?: string | string[] | null
  type?: string | string[] | null
  payment_status?: string | string[] | null
  /** Inclusive, `YYYY-MM-DD`. */
  date_from?: string | null
  /** Inclusive, `YYYY-MM-DD`. */
  date_to?: string | null
}

export function listExpenses(
  query: ListQuery<ExpenseFilters>,
  signal?: AbortSignal,
): Promise<Page<ExpenseRow>> {
  return fetchList<ExpenseRow>(PATH, query, EXPENSE_LIST_FIELDS, signal)
}

export type ExpenseDetail = ExpenseRow & {
  description: string | null
  /** The URL of the original document, or null when none was attached. */
  file_content: string | null
  file_mimetype: string | null
}

export function fetchExpense(id: string, signal?: AbortSignal): Promise<ExpenseDetail> {
  return apiFetch<ExpenseDetail>(detailPath(id), { signal })
}

/** The values a new one starts with: see `fetchDefaultValues`. */
export function fetchExpenseDefaults(signal?: AbortSignal): Promise<Partial<ExpenseDetail>> {
  return fetchDefaultValues<ExpenseDetail>(PATH, signal)
}

/**
 * Every key optional: a draft may be incomplete, and `confirm/` refuses the
 * one missing a name, a date, a contact, an account or a subtotal. No
 * `amount_total`: the backend derives it.
 */
export interface ExpenseCreatePayload {
  /** Defaults to `invoice` server-side. */
  type?: ExpenseType | null
  /** A contact id. */
  contact?: string | null
  /** An account id. */
  account?: string | null
  /** `YYYY-MM-DD`. */
  date?: string | null
  /** Before tip and tax. */
  amount_subtotal?: number | null
  /** Defaults to 0 server-side, and is never null there. */
  amount_tax?: number | null
  /**
   * A category id, or `null`. General, or owned by `account`: another
   * account's is a 422 on `category`.
   */
  category?: string | null
  name?: string | null
  reference?: string | null
  due_date?: string | null
  description?: string | null
  /** Defaults to EUR server-side. */
  currency_code?: CurrencyCode | null
}

/**
 * The multipart body of a creation.
 *
 * A form cannot carry a `null`: an empty part would arrive as `''`, which the
 * backend reads as a value -- an invalid date, say. So a `null` is LEFT OUT,
 * and the backend fills the field from its default, which is null for every
 * nullable one -- as in `documentFormData`. The file goes under
 * `file_content`, the schema's own name, and only when given.
 */
export function expenseFormData(payload: ExpenseCreatePayload, file: Blob | null): FormData {
  const body = new FormData()
  const keys = [
    'type',
    'contact',
    'account',
    'category',
    'date',
    'amount_subtotal',
    'amount_tax',
    'name',
    'reference',
    'due_date',
    'description',
    'currency_code',
  ] as const
  for (const key of keys) {
    const value = payload[key]
    if (value !== null && value !== undefined) body.append(key, String(value))
  }
  if (file) body.append('file_content', file)
  return body
}

/**
 * POST multipart: `apiFetch` sets no Content-Type on a FormData body, so the
 * browser writes the boundary. A 422 is located under `["form", <field>]` or
 * `["file", "file_content"]`; parseApiError reads the last element either way.
 */
export function createExpense(
  payload: ExpenseCreatePayload,
  file: Blob | null,
): Promise<ExpenseDetail> {
  return apiFetch<ExpenseDetail>(PATH, { method: 'POST', body: expenseFormData(payload, file) })
}

/**
 * What every expense of one `/upload/` batch starts with, completing what the
 * OCR reads on each file: the backend's `ExpenseUploadFormSchema`.
 */
export interface ExpenseUploadPayload {
  type?: ExpenseType | null
  /** An account id. */
  account?: string | null
  /** A category id: general, or owned by `account`. */
  category?: string | null
}

/**
 * The multipart body of an upload: one `files` part per file, and the shared
 * values spelled as in expenseFormData -- a `null` left out.
 */
export function expenseUploadFormData(
  payload: ExpenseUploadPayload,
  files: readonly Blob[],
): FormData {
  const body = new FormData()
  for (const key of ['type', 'account', 'category'] as const) {
    const value = payload[key]
    if (value !== null && value !== undefined) body.append(key, value)
  }
  for (const file of files) body.append('files', file)
  return body
}

/**
 * `POST /accounting/expenses/upload/`: one DRAFT expense per file, read by the
 * OCR provider, ALL OR NOTHING -- a supplier it reads and the contacts lack is
 * created with them. A refused file lands under `files` in ApiError.fields;
 * 503 when no OCR provider is set up, 502 when it failed on a file -- both with
 * a readable `detail`. Answers the expenses in the order of `files`.
 */
export function uploadExpenses(
  payload: ExpenseUploadPayload,
  files: readonly Blob[],
): Promise<ExpenseDetail[]> {
  return apiFetch<ExpenseDetail[]>(`${PATH}upload/`, {
    method: 'POST',
    body: expenseUploadFormData(payload, files),
  })
}

/** A PATCH body, and only the edited keys: see the PATCH asymmetry in users.ts. */
export type ExpenseUpdatePayload = Partial<ExpenseCreatePayload>

export function updateExpense(id: string, payload: ExpenseUpdatePayload): Promise<ExpenseDetail> {
  return patchJson<ExpenseDetail>(detailPath(id), payload)
}

/**
 * Refused while the expense has payments or movements -- `PROTECT` foreign
 * keys, reported by the backend as a validation error. The refusal is the
 * caller's banner.
 */
export function deleteExpense(id: string): Promise<void> {
  return apiDelete(detailPath(id))
}

// ------------------------------------------------------------- status

/**
 * The body of a status action is the LIST's filters, flat -- the backend reads
 * `ExpenseFilterSchema` -- a list's selection being `{ id: [...] }` (a
 * `SelectionFilter`). Through `bodyFilters`, so a multi-valued one stays a JSON
 * list. Never empty: the backend refuses a selection without a filter, which
 * would be every expense.
 */
function statusBody(filters: ExpenseFilters): Record<string, string | string[]> {
  return bodyFilters(filters)
}

/**
 * Draft -> done, booking the movement of each expense the filters match. All
 * or nothing: a 422 keyed by the expense refused -- not a draft, or missing a
 * name, a date, a contact, an account or a subtotal. Answers 204: read the
 * expense again for its status.
 */
export function confirmExpenses(filters: ExpenseFilters): Promise<void> {
  return postJson<void>(`${PATH}confirm/`, statusBody(filters))
}

/**
 * Done -> draft, deleting the movement. Refused while a payment is not
 * cancelled: once a draft, its amount could drop under what was paid.
 */
export function resetExpenses(filters: ExpenseFilters): Promise<void> {
  return postJson<void>(`${PATH}reset/`, statusBody(filters))
}

// ------------------------------------------------------------- payments

/**
 * A payment as the expense's own route returns it: a payment row without the
 * target keys, which would only name this expense again, nor `state` and
 * `contact`, the same on every one -- done, to the expense's supplier.
 */
export type ExpensePaymentDetail = Omit<PaymentRow, 'target_type' | 'expense' | 'state' | 'contact'>

function paymentsPath(expenseId: string): string {
  return `${detailPath(expenseId)}payments/`
}

/**
 * EVERY done payment of the expense, the latest first: the route is not paged
 * -- an expense is paid in a handful of instalments -- and answers a bare
 * array. A cancelled one is no longer listed. Needs `totem.expense.read`.
 */
export function listExpensePayments(
  expenseId: string,
  signal?: AbortSignal,
): Promise<ExpensePaymentDetail[]> {
  return apiFetch<ExpensePaymentDetail[]>(paymentsPath(expenseId), { signal })
}

/**
 * No `state` and no `contact`: the backend registers the payment DONE, to the
 * expense's supplier, and accepts neither key. No `direction` and no
 * `currency_code` either: optional, defaulted from the expense (outgoing, in
 * its currency), and any other value is refused -- a screen has nothing to
 * choose.
 */
export interface ExpensePaymentCreatePayload {
  /** `YYYY-MM-DD`. */
  date: string
  /** Positive, and no more than what is due on the expense. */
  amount: number
  /** A payment method id. */
  payment_method: string
  reference?: string | null
}

/** Needs `totem.expense.update`: paying an expense changes it. */
export function registerExpensePayment(
  expenseId: string,
  payload: ExpensePaymentCreatePayload,
): Promise<ExpensePaymentDetail> {
  return postJson<ExpensePaymentDetail>(paymentsPath(expenseId), payload)
}

/** A PATCH body, and only the edited keys: see the PATCH asymmetry in users.ts. */
export type ExpensePaymentUpdatePayload = Partial<ExpensePaymentCreatePayload>

export function updateExpensePayment(
  expenseId: string,
  paymentId: string,
  payload: ExpensePaymentUpdatePayload,
): Promise<ExpensePaymentDetail> {
  return patchJson<ExpensePaymentDetail>(
    `${paymentsPath(expenseId)}${encodeURIComponent(paymentId)}/`,
    payload,
  )
}

/**
 * DELETE, but a CANCEL: the payment stays, `cancelled`, and only its movement
 * goes -- the expense's paid amount with it. It then drops out of the
 * expense's list, which shows the done ones alone.
 */
export function cancelExpensePayment(expenseId: string, paymentId: string): Promise<void> {
  return apiDelete(`${paymentsPath(expenseId)}${encodeURIComponent(paymentId)}/`)
}

// ------------------------------------------------------------- relations

/**
 * An expense as its display-name route answers. A `type`, for the implicit
 * index signature `RelationRecord` needs.
 */
export type ExpenseRef = {
  /** A ULID. */
  id: string
  number: string
  name: string | null
  reference: string | null
}

export const EXPENSE_RELATION_FIELDS = [
  'id',
  'number',
  'name',
  'reference',
] as const satisfies readonly (keyof ExpenseRef)[]

/**
 * The loader of an expense dropdown: `RelationFetch` shaped. `search` matches
 * the number, the name or the reference, server-side.
 */
export function searchExpenses(search: string | null, signal?: AbortSignal): Promise<ExpenseRef[]> {
  return fetchAllPages<ExpenseRef>(PATH, EXPENSE_RELATION_FIELDS, { filters: { search } }, signal)
}

/** The labels of a few known expenses: `RelationResolve` shaped, for a filter. */
export function expenseDisplayNames(ids: string[], signal?: AbortSignal): Promise<ExpenseRef[]> {
  return fetchDisplayNames<ExpenseRef>(PATH, ids, signal)
}

/**
 * The label of an expense: `EXP/2026/00001 · Office rent`, the number with the
 * user's name for it -- else with the supplier's reference, in brackets. Not
 * the generic `displayRelation`, which would read the name ALONE: optional,
 * and no way to tell two expenses apart without their number. Tolerant of a
 * missing key: a record restored from a URL may hold nothing but its id.
 */
export function displayExpense(record: RelationRecord): string {
  const number = typeof record.number === 'string' ? record.number.trim() : ''
  const name = typeof record.name === 'string' ? record.name.trim() : ''
  const reference = typeof record.reference === 'string' ? record.reference.trim() : ''
  if (number && name) return `${number} · ${name}`
  if (number && reference) return `${number} (${reference})`
  return number || name || reference || String(record.id)
}
