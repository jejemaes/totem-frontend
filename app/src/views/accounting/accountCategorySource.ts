/*
 * What the accounting category views share: how categories are fetched,
 * filtered and sorted, and their Delete (see records/recordSource.ts). The
 * container above the view draws the filter bar from it.
 *
 * The `account` filter is the OWNER, not `applicable_to`: these views manage
 * categories, so "the ones belonging to BANK" is the question, and mixing the
 * general ones in would make every account look like it owns them.
 */

import { deleteAction, type RecordAction } from '@/components/actions/actions'
import type { FilterFields } from '@/components/filters/filters'
import { defineRecordSource } from '@/components/records/recordSource'
import {
  ACCOUNT_CATEGORY_SORTABLE,
  deleteAccountCategory,
  listAccountCategories,
  type AccountCategoryFilters,
  type AccountCategoryRow,
} from '@/resources/accountCategories'
import { accountDisplayNames, displayAccount, searchAccounts } from '@/resources/accounts'

/**
 * The filters this screen offers. The key of each entry is the query parameter
 * the API takes and the one that ends up in the URL.
 */
const FILTER_FIELDS: FilterFields = {
  search: {
    type: 'string',
    label: 'Search',
    help_text: 'Matches the category name.',
  },
  account: {
    type: 'many2one',
    // Several at once: the backend's `account` is a MultiValue, `null` being
    // the general categories.
    widget: 'many2many_tags',
    label: 'Account',
    help_text: 'Keep the categories owned by these accounts, or the general ones.',
    allowNull: true,
    nullLabel: 'General',
    options: {
      fetch: searchAccounts,
      resolve: accountDisplayNames,
      relationDisplay: displayAccount,
      permission: 'totem.account.read',
    },
  },
}

const ACTIONS: RecordAction<AccountCategoryRow>[] = [
  deleteAction<AccountCategoryRow>({
    permission: 'totem.accountcategory.delete',
    header: 'Delete this category?',
    message: (category) =>
      `“${category.name}” will be removed. Its movements are kept, uncategorised.`,
    remove: (category) => deleteAccountCategory(category.id),
  }),
]

export const ACCOUNT_CATEGORY_SOURCE = defineRecordSource<
  AccountCategoryRow,
  AccountCategoryFilters
>({
  fetchPage: listAccountCategories,
  filterFields: FILTER_FIELDS,
  sortField: 'name',
  sortable: ACCOUNT_CATEGORY_SORTABLE,
  extraFields: ['name'],
  recordActions: ACTIONS,
  // The same Delete beside the form: a RecordEditor leaves the record once it is gone.
  formActions: ACTIONS,
})
