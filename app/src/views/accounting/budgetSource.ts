/*
 * What the budget views share: how budgets are fetched, filtered and sorted,
 * and their Delete (see records/recordSource.ts). The container above the view
 * draws the filter bar from it.
 */

import { deleteAction, type RecordAction } from '@/components/actions/actions'
import type { FilterFields } from '@/components/filters/filters'
import { defineRecordSource } from '@/components/records/recordSource'
import { accountDisplayNames, displayAccount, searchAccounts } from '@/resources/accounts'
import {
  BUDGET_SORTABLE,
  deleteBudget,
  listBudgets,
  type BudgetFilters,
  type BudgetRow,
} from '@/resources/budgets'
import { displayUser, searchUsers, userDisplayNames } from '@/resources/users'

/**
 * The filters this screen offers. The key of each entry is the query parameter
 * the API takes and the one that ends up in the URL.
 */
const FILTER_FIELDS: FilterFields = {
  name: {
    type: 'string',
    label: 'Name',
    help_text: 'Matches the budget name, case-insensitive.',
  },
  account: {
    type: 'many2one',
    // Several at once: the backend's `account` is a MultiValue. No "empty"
    // entry: a budget always has an account, and the field refuses `null`.
    widget: 'many2many_tags',
    label: 'Account',
    help_text: 'Keep the budgets of these accounts.',
    options: {
      fetch: searchAccounts,
      // What labels an account restored from the URL: a filter has no nested
      // record to show, only the id the link carried.
      resolve: accountDisplayNames,
      relationDisplay: displayAccount,
      permission: 'totem.account.read',
    },
  },
  user: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'User',
    help_text: 'Keep the budgets these users are in charge of.',
    allowNull: true,
    nullLabel: 'Nobody',
    options: {
      fetch: searchUsers,
      resolve: userDisplayNames,
      relationDisplay: displayUser,
      permission: 'totem.user.read',
    },
  },
  active: {
    type: 'boolean',
    label: 'Active',
    help_text: 'Keep the active budgets, or the archived ones.',
  },
}

const ACTIONS: RecordAction<BudgetRow>[] = [
  deleteAction<BudgetRow>({
    permission: 'totem.budget.delete',
    header: 'Delete this budget?',
    message: (budget) => `“${budget.name}” will be removed, with its positions and lines.`,
    remove: (budget) => deleteBudget(budget.id),
  }),
]

export const BUDGET_SOURCE = defineRecordSource<BudgetRow, BudgetFilters>({
  fetchPage: listBudgets,
  filterFields: FILTER_FIELDS,
  // The one departure from the other lists: this endpoint has no `search`,
  // its free-text filter is `name`. Declared here, the container's useFilter
  // and its bar's box agree on it -- set on one only, the badge would count
  // the box as a hidden filter, or the box would write a `search` the backend
  // ignores.
  searchKey: 'name',
  sortField: 'name',
  sortable: BUDGET_SORTABLE,
  extraFields: ['name'],
  recordActions: ACTIONS,
  // The same Delete beside the form: a RecordEditor leaves the record once it is gone.
  formActions: ACTIONS,
})
