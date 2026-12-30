/*
 * What the website menu views share: how menu items are fetched, filtered and
 * sorted, and their Delete (see records/recordSource.ts). The container above
 * the view draws the filter bar from it.
 */

import { deleteAction, type RecordAction } from '@/components/actions/actions'
import type { FilterFields } from '@/components/filters/filters'
import { defineRecordSource } from '@/components/records/recordSource'
import {
  deleteWebsiteMenu,
  listWebsiteMenus,
  searchWebsiteMenus,
  WEBSITE_MENU_SORTABLE,
  websiteMenuDisplayNames,
  type WebsiteMenuFilters,
  type WebsiteMenuRow,
} from '@/resources/websiteMenus'
import { displayPage, searchWebsitePages, websitePageDisplayNames } from '@/resources/websitePages'

/**
 * The filters this screen offers. The key of each entry is the query parameter
 * the API takes and the one that ends up in the URL -- one name, so a link is
 * always a faithful description of the request behind it.
 */
const FILTER_FIELDS: FilterFields = {
  search: {
    type: 'string',
    label: 'Search',
    help_text: 'Matches the name or the link.',
  },
  name: {
    type: 'string',
    label: 'Name',
    help_text: 'Filter on the menu name.',
  },
  parent: {
    type: 'many2one',
    // Several at once: the backend's `parent` and `target_page` are MultiValues.
    widget: 'many2many_tags',
    label: 'Parent',
    help_text: 'Keep the direct children of these menu items.',
    allowNull: true,
    nullLabel: 'Top level',
    // The same loader the menu form's own parent field uses: the endpoint and
    // its `?fields=` list belong to the resource module, not here. `resolve`
    // labels a parent restored from the URL, which arrives as a bare id.
    options: {
      fetch: searchWebsiteMenus,
      resolve: websiteMenuDisplayNames,
      permission: 'totem.websitemenu.read',
    },
  },
  target_page: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Target page',
    help_text: 'Keep the items pointing at these pages.',
    allowNull: true,
    nullLabel: 'No page',
    options: {
      fetch: searchWebsitePages,
      resolve: websitePageDisplayNames,
      // A page has a `title`, not a `name`: the generic label would be its id.
      relationDisplay: displayPage,
      permission: 'totem.websitepage.read',
    },
  },
}

/**
 * `parent` is `on_delete=PROTECT`, so an item with children cannot be removed.
 * The refusal lands in ListView's banner, as-is.
 */
const ACTIONS: RecordAction<WebsiteMenuRow>[] = [
  deleteAction<WebsiteMenuRow>({
    permission: 'totem.websitemenu.delete',
    header: 'Delete this menu item?',
    message: (item) => `“${item.name}” will be removed from the website menu.`,
    remove: (item) => deleteWebsiteMenu(item.id),
  }),
]

export const WEBSITE_MENU_SOURCE = defineRecordSource<WebsiteMenuRow, WebsiteMenuFilters>({
  fetchPage: listWebsiteMenus,
  filterFields: FILTER_FIELDS,
  sortField: 'sequence',
  sortable: WEBSITE_MENU_SORTABLE,
  extraFields: ['name'],
  recordActions: ACTIONS,
  // The same Delete beside the form: a RecordEditor leaves the record once it is gone.
  formActions: ACTIONS,
})
