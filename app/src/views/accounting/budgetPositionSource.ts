/*
 * What the views of ONE budget's positions share: how they are filtered (see
 * records/recordSource.ts). A chart-only screen, so no `fetchPage`: the chart
 * fetches its groups itself, with the budget in the request PATH.
 */

import type { FilterFields } from '@/components/filters/filters'
import { defineRecordSource } from '@/components/records/recordSource'
import type { BudgetPositionFilters } from '@/resources/budgetPositions'

const FILTER_FIELDS: FilterFields = {
  name: {
    type: 'string',
    label: 'Search',
    help_text: 'Matches the category name.',
  },
}

/** No row type: nothing here is listed record by record. */
export const BUDGET_POSITION_SOURCE = defineRecordSource<{ id: string }, BudgetPositionFilters>({
  filterFields: FILTER_FIELDS,
  // This endpoint's own free-text filter: the box writes `name`.
  searchKey: 'name',
})
