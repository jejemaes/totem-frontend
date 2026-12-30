/*
 * What the views of ONE account's movements share -- the list and the chart:
 * how movements are fetched, filtered and sorted (see records/recordSource.ts).
 *
 * ONE declaration on purpose: the two views read the same query string, and a
 * filter offered by one and not the other would sit in the URL doing nothing
 * after a switch, or be silently dropped by the next write. A function, not a
 * constant, because the category dropdown and the domain depend on the
 * account: a caller showing another account builds another source, and
 * remounts what reads it.
 *
 * The account itself is NOT a filter: it lives in the path, so it is the
 * source's DOMAIN -- sent by the list with every request, merged LAST, and
 * carried by a "Select all", never in the URL, never in the filter dialog.
 * The chart forces it in its own `fetchGroups`, ChartView having no domain.
 */

import { deleteAction } from '@/components/actions/actions'
import type { FilterFields } from '@/components/filters/filters'
import { defineRecordSource, type RecordSource } from '@/components/records/recordSource'
import {
  accountCategoryDisplayNames,
  searchApplicableCategories,
} from '@/resources/accountCategories'
import {
  ACCOUNT_MOVEMENT_SORTABLE,
  deleteAccountMovement,
  listAccountMovements,
  type AccountMovementFilters,
  type AccountMovementRow,
} from '@/resources/accountMovements'
import { contactDisplayNames, displayContact, searchContacts } from '@/resources/contacts'

/**
 * The filters, keyed by the query parameter the API takes.
 *
 * The category dropdown is narrowed with `applicable_to`, exactly like the
 * form's: offering another account's category would filter on something no
 * movement of this account can carry.
 */
function accountMovementFilterFields(accountId: string): FilterFields {
  return {
    search: {
      type: 'string',
      label: 'Search',
      help_text: 'Matches the name or the reference.',
    },
    category: {
      type: 'many2one',
      // Several at once: the backend's `category` is a MultiValue -- and the
      // chart's group-by body gets them as a list.
      widget: 'many2many_tags',
      label: 'Category',
      help_text: 'Keep the movements filed under these categories.',
      allowNull: true,
      nullLabel: 'Uncategorized',
      options: {
        fetch: searchApplicableCategories(accountId),
        resolve: accountCategoryDisplayNames,
        permission: 'totem.accountcategory.read',
      },
    },
    contact: {
      type: 'many2one',
      // A MultiValue too, and NOT narrowed by the account: any contact can be
      // the counterparty of any movement.
      widget: 'many2many_tags',
      label: 'Contact',
      help_text: 'Keep the movements with these counterparties.',
      allowNull: true,
      nullLabel: 'No contact',
      options: {
        fetch: searchContacts,
        resolve: contactDisplayNames,
        relationDisplay: displayContact,
        permission: 'totem.contact.read',
      },
    },
    direction: {
      type: 'selection',
      label: 'Direction',
      help_text: 'Keep the expenses, or the revenues.',
      options: {
        choices: [
          { value: 'debit', label: 'Debit (expense)' },
          { value: 'credit', label: 'Credit (revenue)' },
        ],
      },
    },
    // Calendar days, both INCLUSIVE: the backend compares with gte / lte on a
    // DateField, so "to 16/10" keeps the 16th.
    date_from: {
      type: 'date',
      label: 'From',
      help_text: 'Movements on or after this day.',
    },
    date_to: {
      type: 'date',
      label: 'To',
      help_text: 'Movements on or before this day.',
    },
  }
}

export function accountMovementSource(
  accountId: string,
): RecordSource<AccountMovementRow, AccountMovementFilters> {
  return defineRecordSource<AccountMovementRow, AccountMovementFilters>({
    fetchPage: listAccountMovements,
    filterFields: accountMovementFilterFields(accountId),
    domain: { account: accountId },
    // Newest first, the backend's own default.
    sortField: 'date',
    sortOrder: -1,
    sortable: ACCOUNT_MOVEMENT_SORTABLE,
    // The form's Delete. The list's own stays in AccountMovementListView: it
    // announces `deleted`, the account's balance being stale.
    formActions: [
      deleteAction<AccountMovementRow>({
        permission: 'totem.accountmovement.delete',
        // Booked by a document: that document's, and refused by the backend.
        condition: (movement) => !movement.origin_type,
        header: 'Delete this movement?',
        message: (movement) =>
          `“${movement.name}” will be removed, and the account balance with it.`,
        remove: (movement) => deleteAccountMovement(movement.id),
      }),
    ],
  })
}
