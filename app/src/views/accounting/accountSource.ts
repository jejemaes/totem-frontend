/*
 * What the account views share: how accounts are fetched, filtered and
 * sorted, and their Delete (see records/recordSource.ts). The container above
 * the view draws the filter bar from it.
 */

import { deleteAction, type RecordAction } from '@/components/actions/actions'
import type { FilterFields } from '@/components/filters/filters'
import { defineRecordSource } from '@/components/records/recordSource'
import {
  ACCOUNT_SORTABLE,
  deleteAccount,
  listAccounts,
  type AccountFilters,
  type AccountRow,
} from '@/resources/accounts'

/**
 * The filters this screen offers. The key of each entry is the query parameter
 * the API takes and the one that ends up in the URL.
 */
const FILTER_FIELDS: FilterFields = {
  search: {
    type: 'string',
    label: 'Search',
    help_text: 'Matches the code or the name.',
  },
  active: {
    type: 'boolean',
    label: 'Active',
    help_text: 'Keep the active accounts, or the archived ones.',
  },
}

/**
 * An account holding movements cannot be removed: that FK is
 * `on_delete=PROTECT`. The refusal lands in ListView's banner, as-is -- the
 * backend names the reason better than a generic message would.
 */
const ACTIONS: RecordAction<AccountRow>[] = [
  deleteAction<AccountRow>({
    permission: 'totem.account.delete',
    header: 'Delete this account?',
    message: (account) =>
      `“${account.code} · ${account.name}” and its own categories will be removed.`,
    remove: (account) => deleteAccount(account.id),
  }),
]

export const ACCOUNT_SOURCE = defineRecordSource<AccountRow, AccountFilters>({
  fetchPage: listAccounts,
  filterFields: FILTER_FIELDS,
  sortField: 'code',
  sortable: ACCOUNT_SORTABLE,
  extraFields: ['code', 'name'],
  recordActions: ACTIONS,
  // The same Delete beside the form: a RecordEditor leaves the record once it is gone.
  formActions: ACTIONS,
})
