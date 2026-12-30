/*
 * What the payment views share: how payments are fetched, filtered and sorted
 * (see records/recordSource.ts). The container above the view draws the
 * filter bar from it, and Delete -- on a draft or a cancelled payment only,
 * the states the backend lets go of -- for a row and for the form alike.
 */

import { deleteAction } from '@/components/actions/actions'
import type { FilterFields } from '@/components/filters/filters'
import { defineRecordSource } from '@/components/records/recordSource'
import { contactDisplayNames, displayContact, searchContacts } from '@/resources/contacts'
import { displayExpense, expenseDisplayNames, searchExpenses } from '@/resources/expenses'
import {
  displayPaymentMethod,
  paymentMethodDisplayNames,
  searchPaymentMethods,
} from '@/resources/paymentMethods'
import {
  deletePayment,
  isPaymentDeletable,
  listPayments,
  PAYMENT_DIRECTION_CHOICES,
  PAYMENT_SORTABLE,
  PAYMENT_STATE_CHOICES,
  PAYMENT_TARGET_TYPE_CHOICES,
  type PaymentFilters,
  type PaymentRow,
} from '@/resources/payments'

/**
 * The filters this screen offers, keyed by the query parameter the API takes.
 *
 * `allowNull` ONLY where the backend's MultiValue allows it (`contact`,
 * `target_type`): on the others, declared `allow_null=False`, a `null` item
 * would be a 422.
 */
const FILTER_FIELDS: FilterFields = {
  search: {
    type: 'string',
    label: 'Search',
    help_text: 'Matches the reference.',
  },
  state: {
    type: 'selection',
    widget: 'many2many_tags',
    label: 'State',
    help_text: 'Keep the payments in these states.',
    options: { choices: [...PAYMENT_STATE_CHOICES] },
  },
  // ONE value, unlike its neighbours: the backend's `direction` is not a
  // MultiValue -- and both at once is no filter at all.
  direction: {
    type: 'selection',
    label: 'Direction',
    help_text: 'Keep the money received, or the money paid out.',
    options: { choices: [...PAYMENT_DIRECTION_CHOICES] },
  },
  payment_method: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Payment method',
    help_text: 'Keep the payments made with these methods.',
    options: {
      fetch: searchPaymentMethods,
      resolve: paymentMethodDisplayNames,
      relationDisplay: displayPaymentMethod,
      permission: 'totem.paymentmethod.read',
    },
  },
  contact: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Contact',
    help_text: 'Keep the payments with these counterparties.',
    allowNull: true,
    nullLabel: 'No contact',
    options: {
      fetch: searchContacts,
      resolve: contactDisplayNames,
      relationDisplay: displayContact,
      permission: 'totem.contact.read',
    },
  },
  target_type: {
    type: 'selection',
    widget: 'many2many_tags',
    label: 'Settles',
    help_text: 'Keep the payments settling these kinds of document.',
    allowNull: true,
    nullLabel: 'No document',
    options: { choices: [...PAYMENT_TARGET_TYPE_CHOICES] },
  },
  expense: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Expense',
    help_text: 'Keep the payments settling these expenses.',
    options: {
      fetch: searchExpenses,
      resolve: expenseDisplayNames,
      relationDisplay: displayExpense,
      permission: 'totem.expense.read',
    },
  },
  // Calendar days, both INCLUSIVE: the backend compares with gte / lte on a
  // DateField, so "to 16/10" keeps the 16th.
  date_from: {
    type: 'date',
    label: 'From',
    help_text: 'Payments on or after this day.',
  },
  date_to: {
    type: 'date',
    label: 'To',
    help_text: 'Payments on or before this day.',
  },
}

/** The label a confirmation quotes: the reference, else the date. */
export function paymentLabel(payment: Pick<PaymentRow, 'reference' | 'date'>): string {
  return payment.reference ? `Payment ${payment.reference}` : `The payment of ${payment.date}`
}

/**
 * Offered on a deletable state only; a refusal raced in by another tab lands
 * in the banner, as the backend words it.
 */
const DELETE = deleteAction<PaymentRow>({
  permission: 'totem.payment.delete',
  condition: (payment) => isPaymentDeletable(payment.state),
  header: 'Delete this payment?',
  message: (payment) => `“${paymentLabel(payment)}” will be deleted.`,
  remove: (payment) => deletePayment(payment.id),
})

export const PAYMENT_SOURCE = defineRecordSource<PaymentRow, PaymentFilters>({
  fetchPage: listPayments,
  filterFields: FILTER_FIELDS,
  sortField: 'date',
  sortOrder: -1,
  sortable: PAYMENT_SORTABLE,
  // Read by the Delete whatever the columns: its condition, the label it quotes.
  extraFields: ['state', 'reference', 'date'],
  recordActions: [DELETE],
  formActions: [DELETE],
})
