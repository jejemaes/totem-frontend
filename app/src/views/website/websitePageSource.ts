/*
 * What the website page views share: how pages are fetched, filtered and
 * sorted, and their Delete (see records/recordSource.ts). The container above
 * the view draws the filter bar from it.
 */

import { deleteAction, type RecordAction } from '@/components/actions/actions'
import type { FilterFields } from '@/components/filters/filters'
import { defineRecordSource } from '@/components/records/recordSource'
import {
  deleteWebsitePage,
  listWebsitePages,
  WEBSITE_PAGE_SORTABLE,
  type WebsitePageFilters,
  type WebsitePageRow,
} from '@/resources/websitePages'

/**
 * The filters this screen offers. The key of each entry is the query parameter
 * the API takes and the one that ends up in the URL -- one name, so a link is
 * always a faithful description of the request behind it.
 */
const FILTER_FIELDS: FilterFields = {
  search: {
    type: 'string',
    label: 'Search',
    help_text: 'Matches the title or the slug.',
  },
  title: {
    type: 'string',
    label: 'Title',
    help_text: 'Filter on the page title.',
  },
  slug: {
    type: 'string',
    label: 'Slug',
    help_text: 'Filter on the URL slug.',
  },
  is_published: {
    type: 'boolean',
    label: 'Published',
    help_text: 'Keep the published pages, or the drafts.',
  },
}

/**
 * A page a menu item points at cannot be removed: that FK is
 * `on_delete=PROTECT`. The refusal lands in ListView's banner, as-is.
 */
const ACTIONS: RecordAction<WebsitePageRow>[] = [
  deleteAction<WebsitePageRow>({
    permission: 'totem.websitepage.delete',
    header: 'Delete this page?',
    message: (page) => `“${page.title}” will be removed from the website.`,
    remove: (page) => deleteWebsitePage(page.id),
  }),
]

export const WEBSITE_PAGE_SOURCE = defineRecordSource<WebsitePageRow, WebsitePageFilters>({
  fetchPage: listWebsitePages,
  filterFields: FILTER_FIELDS,
  sortField: 'title',
  sortable: WEBSITE_PAGE_SORTABLE,
  extraFields: ['title'],
  recordActions: ACTIONS,
  // The same Delete beside the form: a RecordEditor leaves the record once it is gone.
  formActions: ACTIONS,
})
