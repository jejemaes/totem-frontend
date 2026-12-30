/*
 * What the payment method views share: how methods are fetched, filtered and
 * sorted, and their Delete (see records/recordSource.ts). The container above
 * the view draws the filter bar from it.
 */

import { deleteAction, type RecordAction } from '@/components/actions/actions'
import type { FilterFields } from '@/components/filters/filters'
import { defineRecordSource } from '@/components/records/recordSource'
import {
  deletePaymentMethod,
  listPaymentMethods,
  PAYMENT_METHOD_SORTABLE,
  PAYMENT_METHOD_TYPE_CHOICES,
  type PaymentMethodFilters,
  type PaymentMethodRow,
} from '@/resources/paymentMethods'

/**
 * The filters this screen offers. The key of each entry is the query parameter
 * the API takes and the one that ends up in the URL.
 */
const FILTER_FIELDS: FilterFields = {
  search: {
    type: 'string',
    label: 'Search',
    // The IBAN has no filter of its own: the backend's search matches it, in
    // its stored form -- typed with spaces, a search finds nothing.
    help_text: 'Matches the code, the name or the IBAN (without spaces).',
  },
  type: {
    type: 'selection',
    // Several at once: the backend's `type` is a MultiValue. No `allowNull`:
    // it is declared `allow_null=False`, and a method always has a type.
    widget: 'many2many_tags',
    label: 'Type',
    help_text: 'Keep the methods of these types.',
    options: { choices: [...PAYMENT_METHOD_TYPE_CHOICES] },
  },
  active: {
    type: 'boolean',
    label: 'Active',
    help_text: 'Keep the active methods, or the archived ones.',
  },
}

/**
 * A method used by a payment cannot be removed: that FK is
 * `on_delete=PROTECT`. The refusal lands in ListView's banner, as-is.
 */
const ACTIONS: RecordAction<PaymentMethodRow>[] = [
  deleteAction<PaymentMethodRow>({
    permission: 'totem.paymentmethod.delete',
    header: 'Delete this payment method?',
    message: (method) => `“${method.code} · ${method.name}” will be deleted.`,
    remove: (method) => deletePaymentMethod(method.id),
  }),
]

export const PAYMENT_METHOD_SOURCE = defineRecordSource<PaymentMethodRow, PaymentMethodFilters>({
  fetchPage: listPaymentMethods,
  filterFields: FILTER_FIELDS,
  sortField: 'sequence',
  sortable: PAYMENT_METHOD_SORTABLE,
  extraFields: ['code', 'name'],
  recordActions: ACTIONS,
  // The same Delete beside the form: a RecordEditor leaves the record once it is gone.
  formActions: ACTIONS,
})
