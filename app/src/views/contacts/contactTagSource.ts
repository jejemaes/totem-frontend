/*
 * What the contact tag views share: how tags are fetched, filtered and sorted
 * (see records/recordSource.ts). The container above the view draws the
 * filter bar from it.
 */

import type { FilterFields } from '@/components/filters/filters'
import { defineRecordSource } from '@/components/records/recordSource'
import {
  CONTACT_TAG_SORTABLE,
  listContactTags,
  type ContactTagFilters,
  type ContactTagRow,
} from '@/resources/contactTags'

/**
 * The filters this screen offers. The key of each entry is the query parameter
 * the API takes and the one that ends up in the URL -- one name, so a link is
 * always a faithful description of the request behind it.
 */
const FILTER_FIELDS: FilterFields = {
  search: {
    type: 'string',
    label: 'Search',
    help_text: 'Matches the tag name, case-insensitive.',
  },
  name: {
    type: 'string',
    label: 'Name',
    help_text: 'Filter on the tag name.',
  },
}

export const CONTACT_TAG_SOURCE = defineRecordSource<ContactTagRow, ContactTagFilters>({
  fetchPage: listContactTags,
  filterFields: FILTER_FIELDS,
  sortField: 'name',
  sortable: CONTACT_TAG_SORTABLE,
})
