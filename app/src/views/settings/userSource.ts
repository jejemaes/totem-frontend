/*
 * What the user account views share -- the table and the cards: how accounts
 * are fetched, filtered and sorted (see records/recordSource.ts).
 *
 * ONE declaration on purpose: the two views read the same query string, and a
 * filter offered by one and not the other would sit in the URL doing nothing
 * after a switch, or be silently dropped by the next write.
 *
 * No record actions: the cards' "Change password" opens a Dialog the card
 * view owns, so it stays declared there, closing over it.
 */

import type { FilterFields } from '@/components/filters/filters'
import { defineRecordSource } from '@/components/records/recordSource'
import { listUsers, USER_SORTABLE, type UserFilters, type UserRow } from '@/resources/users'

/**
 * Keyed by the query parameter the API takes and the one that ends up in the
 * URL -- one name, so a link is always a faithful description of the request
 * behind it.
 */
const FILTER_FIELDS: FilterFields = {
  search: {
    type: 'string',
    label: 'Search',
    help_text: 'Matches the login or the email.',
  },
  login: {
    type: 'string',
    label: 'Login',
    help_text: 'Filter on the login.',
  },
  email: {
    type: 'string',
    label: 'Email',
    help_text: 'Filter on the email address.',
  },
  is_active: {
    type: 'boolean',
    label: 'Active',
    help_text: 'Keep the active accounts, or the deactivated ones.',
  },
}

export const USER_SOURCE = defineRecordSource<UserRow, UserFilters>({
  fetchPage: listUsers,
  filterFields: FILTER_FIELDS,
  sortField: 'login',
  sortable: USER_SORTABLE,
})
