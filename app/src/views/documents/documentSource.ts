/*
 * What the document views share -- the table, the cards, the file manager
 * around them: how documents are fetched, filtered and sorted, and what can be
 * done to one (see records/recordSource.ts).
 *
 * ONE declaration on purpose: the views read the same query string, so a
 * filter offered by one and not the other would sit in the URL doing nothing
 * after a switch, or be silently dropped by the next write; and an action
 * offered by one only -- the table had a Delete the cards did not, and its own
 * Download -- would make the same document do different things depending on
 * how it is drawn.
 */

import { deleteAction, type RecordAction } from '@/components/actions/actions'
import type { FilterFields } from '@/components/filters/filters'
import { defineRecordSource } from '@/components/records/recordSource'
import { contactDisplayNames, displayContact, searchContacts } from '@/resources/contacts'
import {
  deleteDocument,
  DOCUMENT_SORTABLE,
  DOCUMENT_TYPE_CHOICES,
  documentDisplayNames,
  listDocuments,
  searchDocuments,
  type DocumentFilters,
  type DocumentRow,
} from '@/resources/documents'
import {
  documentTagCategoryDisplayNames,
  searchDocumentTagCategories,
} from '@/resources/documentTagCategories'
import {
  documentFolderDisplayNames,
  searchDocumentFolders,
} from '@/resources/documentFolders'
import { documentTagDisplayNames, searchDocumentTags } from '@/resources/documentTags'

/**
 * Keyed by the query parameter the API takes and the one that ends up in the
 * URL. Every relation is a backend `MultiValue`, hence `many2many_tags`.
 */
const FILTER_FIELDS: FilterFields = {
  search: {
    type: 'string',
    label: 'Search',
    help_text: 'Matches the name.',
  },
  // What an upload's toast links to (`?id=a,b`): the documents it created.
  id: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Documents',
    help_text: 'Keep these documents only.',
    options: { fetch: searchDocuments, resolve: documentDisplayNames },
  },
  tag: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Tags',
    help_text: 'Keep the documents carrying ANY of these tags.',
    options: {
      fetch: searchDocumentTags,
      resolve: documentTagDisplayNames,
      permission: 'totem.documenttag.read',
    },
  },
  tag_category: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Tag categories',
    help_text: 'Keep the documents carrying a tag of any of these categories.',
    options: {
      fetch: searchDocumentTagCategories,
      resolve: documentTagCategoryDisplayNames,
      permission: 'totem.documenttagcategory.read',
    },
  },
  contact: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Contact',
    help_text: 'Keep the documents about these contacts.',
    // The backend's `contact` takes `null` (`allow_null` left on), and a
    // document filed under no one is a question worth asking.
    allowNull: true,
    nullLabel: 'No contact',
    options: {
      fetch: searchContacts,
      resolve: contactDisplayNames,
      relationDisplay: displayContact,
      permission: 'totem.contact.read',
    },
  },
  document_type: {
    type: 'selection',
    widget: 'many2many_tags',
    label: 'Type',
    help_text: 'Keep the uploaded files, or the texts written here.',
    options: { choices: [...DOCUMENT_TYPE_CHOICES] },
  },
  mimetype: {
    type: 'string',
    label: 'Mimetype',
    help_text: 'The start of the mimetype: “image/” for every image, “application/pdf”…',
  },
  /*
   * The folder panel's two keys -- INVISIBLE: the tree beside the documents is
   * their control, so the dialog neither shows nor clears them, and the badge
   * does not count them. Declared all the same, so the list owns them in the
   * URL with its page and ordering. See documentFolderTree.ts for which node
   * sets which.
   */
  folder: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Folder',
    allowNull: true,
    nullLabel: 'No folder',
    invisible: true,
    options: { fetch: searchDocumentFolders, resolve: documentFolderDisplayNames },
  },
  folder_tree: {
    type: 'many2one',
    label: 'Folder tree',
    invisible: true,
    options: { fetch: searchDocumentFolders },
  },
}

/**
 * A click on a throwaway `<a download>`: the URL is signed and same-origin, so
 * the browser saves the file under its name rather than opening it.
 * `window.open` would display a PDF or an image instead, and be blocked as a
 * popup once a menu's click is no longer the current gesture.
 */
function download(document: DocumentRow): void {
  if (!document.file) return
  const link = window.document.createElement('a')
  link.href = document.file
  link.download = document.name
  link.click()
}

/** On a file only -- a text has none. */
const DOWNLOAD: RecordAction<DocumentRow> = {
  key: 'download',
  label: 'Download',
  icon: 'pi pi-download',
  condition: (document) => typeof document.file === 'string' && document.file !== '',
  run: ([document]) => download(document),
}

const DELETE = deleteAction<DocumentRow>({
  permission: 'totem.document.delete',
  header: 'Delete this document?',
  message: (document) => `“${document.name}” will be deleted, with its file.`,
  remove: (document) => deleteDocument(document.id),
})

export const DOCUMENT_SOURCE = defineRecordSource<DocumentRow, DocumentFilters>({
  fetchPage: listDocuments,
  filterFields: FILTER_FIELDS,
  // Newest first, the backend's own default ordering.
  sortField: 'create_date',
  sortOrder: -1,
  sortable: DOCUMENT_SORTABLE,
  // Read by the actions whatever the view draws: the name the confirmation
  // quotes and the download saves under, the file it fetches.
  extraFields: ['name', 'file'],
  recordActions: [DOWNLOAD, DELETE],
  // Beside the form too: the file is saved from where it is shown.
  formActions: [DOWNLOAD, DELETE],
})
