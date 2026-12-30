/*
 * What the contact views share: how contacts are fetched, filtered and sorted
 * (see records/recordSource.ts). The container above the view draws the
 * filter bar from it.
 */

import type { FilterFields } from '@/components/filters/filters'
import { defineRecordSource } from '@/components/records/recordSource'
import {
  CONTACT_SORTABLE,
  listContacts,
  type ContactFilters,
  type ContactRow,
} from '@/resources/contacts'
import { contactTagDisplayNames, searchContactTags } from '@/resources/contactTags'
import { countryDisplayNames, searchCountries } from '@/resources/countries'

/**
 * The filters this screen offers. The key of each entry is the query parameter
 * the API takes and the one that ends up in the URL -- one name, so a link is
 * always a faithful description of the request behind it.
 */
const FILTER_FIELDS: FilterFields = {
  search: {
    type: 'string',
    label: 'Search',
    help_text: 'Matches the name of a person or a company, the email or the VAT number.',
  },
  is_company: {
    type: 'boolean',
    label: 'Company',
    help_text: 'Yes for the companies only, No for the persons only.',
  },
  email: {
    type: 'string',
    label: 'Email',
    help_text: 'Filter on the email address.',
  },
  city: {
    type: 'string',
    label: 'City',
    help_text: 'Filter on the city.',
  },
  country: {
    type: 'many2one',
    // Several at once: the backend's `country` is a MultiValue.
    widget: 'many2many_tags',
    label: 'Country',
    help_text: 'Keep the contacts of these countries.',
    allowNull: true,
    nullLabel: 'No country',
    // The same loader the contact form's own country field uses: the endpoint,
    // its `?fields=` list and the name of its search parameter all belong to
    // the resource module, not here. `resolve` labels a country restored from
    // the URL, which arrives as a bare code.
    options: {
      fetch: searchCountries,
      resolve: countryDisplayNames,
      permission: 'totem.country.read',
    },
  },
  tag: {
    type: 'many2one',
    label: 'Tag',
    help_text: 'Keep the contacts carrying this tag.',
    options: {
      fetch: searchContactTags,
      resolve: contactTagDisplayNames,
      permission: 'totem.contacttag.read',
    },
  },
}

export const CONTACT_SOURCE = defineRecordSource<ContactRow, ContactFilters>({
  fetchPage: listContacts,
  filterFields: FILTER_FIELDS,
  sortField: 'display_name',
  sortable: CONTACT_SORTABLE,
})
