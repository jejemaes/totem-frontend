/*
 * What the expense views share: how expenses are fetched, filtered and
 * sorted, and what can be done to them -- one row's Delete, and Confirm /
 * Reset to draft on a selection (see records/recordSource.ts). Declared apart
 * from ExpenseListView so a card view, a container's filter bar, or a picker
 * in a Dialog reads the same declaration.
 *
 * Delete is a record action: an expense with payments or movements is refused
 * by its `PROTECT` foreign keys, and the backend's message lands in the
 * container's banner, as-is. Confirm and Reset to draft are selection actions
 * -- the routes take a filter already: the picked ids, or on "Select all" the
 * list's filters as they stand, search and URL included. An unfiltered
 * "Select all" is refused by the backend: an empty filter would be every
 * expense, and it asks for at least one. Offered whatever the statuses picked
 * -- a selection action has no `condition` -- and refused as a whole by the
 * backend when one expense cannot go: the 422 names it in the banner.
 *
 * The expense FORM offers them too, through `formActions` -- the same
 * constants, adapted to one record by `forRecord`, with the condition the
 * selection cannot have (Confirm on a draft, Reset on a done expense), and
 * Delete, which a RecordEditor reads as "leave the record".
 */

import { deleteAction, forRecord, type SelectionAction } from '@/components/actions/actions'
import type { FilterFields } from '@/components/filters/filters'
import { defineRecordSource } from '@/components/records/recordSource'
import {
  accountCategoryDisplayNames,
  searchAccountCategories,
} from '@/resources/accountCategories'
import { accountDisplayNames, displayAccount, searchAccounts } from '@/resources/accounts'
import { contactDisplayNames, displayContact, searchContacts } from '@/resources/contacts'
import {
  confirmExpenses,
  deleteExpense,
  displayExpense,
  fetchExpense,
  EXPENSE_PAYMENT_STATUS_CHOICES,
  EXPENSE_SORTABLE,
  EXPENSE_STATUS_CHOICES,
  EXPENSE_TYPE_CHOICES,
  expenseDisplayNames,
  listExpenses,
  resetExpenses,
  searchExpenses,
  type ExpenseDetail,
  type ExpenseFilters,
  type ExpenseRow,
} from '@/resources/expenses'

/**
 * The filters the expense views offer, keyed by the query parameter the API takes.
 * `allowNull` on `category` alone: every other MultiValue of the backend is
 * declared `allow_null=False` -- an expense always has a supplier and an
 * account, while its category is optional.
 *
 * The category filter offers EVERY category, not `applicable_to` one account
 * as the form does: the list spans all the accounts.
 */
const FILTER_FIELDS: FilterFields = {
  search: {
    type: 'string',
    label: 'Search',
    help_text: 'Matches the number, the name or the supplier reference.',
  },
  // What an upload's toast links to (`?id=a,b`): the expenses it created.
  id: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Expenses',
    help_text: 'Keep these expenses only.',
    options: {
      fetch: searchExpenses,
      resolve: expenseDisplayNames,
      relationDisplay: displayExpense,
    },
  },
  contact: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Supplier',
    help_text: 'Keep the expenses of these suppliers.',
    options: {
      fetch: searchContacts,
      resolve: contactDisplayNames,
      relationDisplay: displayContact,
      permission: 'totem.contact.read',
    },
  },
  account: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Account',
    help_text: 'Keep the expenses booked on these accounts.',
    options: {
      fetch: searchAccounts,
      resolve: accountDisplayNames,
      relationDisplay: displayAccount,
      permission: 'totem.account.read',
    },
  },
  category: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Category',
    help_text: 'Keep the expenses filed under these categories.',
    allowNull: true,
    nullLabel: 'Uncategorized',
    options: {
      fetch: searchAccountCategories,
      resolve: accountCategoryDisplayNames,
      permission: 'totem.accountcategory.read',
    },
  },
  status: {
    type: 'selection',
    widget: 'many2many_tags',
    label: 'Status',
    help_text: 'Keep the expenses in these statuses.',
    options: { choices: [...EXPENSE_STATUS_CHOICES] },
  },
  type: {
    type: 'selection',
    widget: 'many2many_tags',
    label: 'Type',
    help_text: 'Keep the expenses of these types.',
    options: { choices: [...EXPENSE_TYPE_CHOICES] },
  },
  payment_status: {
    type: 'selection',
    widget: 'many2many_tags',
    label: 'Payment status',
    help_text: 'Keep the expenses in these payment statuses.',
    options: { choices: [...EXPENSE_PAYMENT_STATUS_CHOICES] },
  },
  // Calendar days, both INCLUSIVE: the backend compares with gte / lte on a
  // DateField, so "to 16/10" keeps the 16th.
  date_from: {
    type: 'date',
    label: 'From',
    help_text: 'Expenses dated on or after this day.',
  },
  date_to: {
    type: 'date',
    label: 'To',
    help_text: 'Expenses dated on or before this day.',
  },
}

/** Both reload: the statuses (and the due amounts) of the page change. */
const CONFIRM: SelectionAction<ExpenseFilters> = {
  key: 'confirm',
  label: 'Confirm',
  icon: 'pi pi-check',
  severity: 'success',
  permission: 'totem.expense.update',
  reload: true,
  run: (filter) => confirmExpenses(filter),
}

const RESET: SelectionAction<ExpenseFilters> = {
  key: 'reset',
  label: 'Reset to draft',
  icon: 'pi pi-undo',
  severity: 'secondary',
  permission: 'totem.expense.update',
  confirm: {
    header: 'Reset these expenses to draft?',
    message: 'Their movements are deleted. Refused while one still has payments.',
  },
  reload: true,
  run: (filter) => resetExpenses(filter),
}

const DELETE = deleteAction<ExpenseRow>({
  permission: 'totem.expense.delete',
  header: 'Delete this expense?',
  message: (expense) => `“${expense.number}” will be deleted, with its file.`,
  remove: (expense) => deleteExpense(expense.id),
})

export const EXPENSE_SOURCE = defineRecordSource<ExpenseRow, ExpenseFilters>({
  fetchPage: listExpenses,
  filterFields: FILTER_FIELDS,
  // Newest first, the backend's own default.
  sortField: 'date',
  sortOrder: -1,
  sortable: EXPENSE_SORTABLE,
  // The delete confirmation quotes the number, ticked as a column or not.
  extraFields: ['number'],
  recordActions: [DELETE],
  selectionActions: [CONFIRM, RESET],
  // A bulk route answers 204: each re-reads the expense, the form re-seeds.
  formActions: [
    forRecord(CONFIRM, {
      condition: (expense: ExpenseDetail) => expense.status === 'draft',
      reread: fetchExpense,
    }),
    forRecord(RESET, {
      condition: (expense: ExpenseDetail) => expense.status === 'done',
      reread: fetchExpense,
      confirm: {
        header: 'Reset to draft?',
        message: 'Its movement is deleted. Refused while it still has payments.',
      },
    }),
    DELETE,
  ],
})
