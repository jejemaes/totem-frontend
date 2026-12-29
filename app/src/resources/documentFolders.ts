/**
 * /api/v1/document/folders/ -- the tree of folders the documents are filed in.
 *
 * A document is in ONE folder at most, or in none (`Document.folder`). The
 * tree is at most five levels deep, and the backend keeps it: a parent that
 * would make a cycle or a sixth level is refused on `parent` (a 422 the form
 * shows under that field), and a folder still holding a document or a folder
 * cannot be deleted -- its foreign keys are PROTECT, so deleting a folder can
 * never take its documents' files with it.
 *
 * Two reads: `/tree/`, the whole forest nested in one request, for the folder
 * panel; and the ordinary flat list, for the parent picker.
 */

import { apiDelete, apiFetch, patchJson, postJson } from '@/api/client'
import { fetchAllPages, fetchDisplayNames } from '@/api/list'

const PATH = '/document/folders/'

function detailPath(id: string): string {
  return `${PATH}${encodeURIComponent(id)}/`
}

/**
 * One folder of `/tree/`, with the folders in it. `children` is ALWAYS present,
 * empty for a leaf. No `?fields=`: the node is not a model schema.
 */
export type DocumentFolderTreeNode = {
  /** A ULID. */
  id: string
  name: string
  children: DocumentFolderTreeNode[]
}

/**
 * Every tree of folders, as the list of their roots, in the backend's tree
 * order; with `root`, the tree of that folder ALONE -- a list of one, and none
 * of the folders above it. An unknown `root` is a 404, not an empty list.
 *
 * Not paginated, and read whole: the panel needs every level to draw the
 * chevrons, and lazy loading per level would cost a request per click on a
 * tree that is five levels deep at most.
 */
export function fetchDocumentFolderTree(
  root: string | null,
  signal?: AbortSignal,
): Promise<DocumentFolderTreeNode[]> {
  const query = root ? `?${new URLSearchParams({ root }).toString()}` : ''
  return apiFetch<DocumentFolderTreeNode[]>(`${PATH}tree/${query}`, { signal })
}

/** A folder as a relation: `Document.folder`, `DocumentFolder.parent`. */
export type DocumentFolderRef = {
  id: string
  name: string
}

export const DOCUMENT_FOLDER_RELATION_FIELDS = [
  'id',
  'name',
] as const satisfies readonly (keyof DocumentFolderRef)[]

/** A `type`, for the implicit index signature `ListFilters` needs. */
export type DocumentFolderFilters = {
  /** Matches the name, case-insensitive. */
  search?: string | null
}

/**
 * The loader of the parent dropdown: `RelationFetch` shaped. Every match, not
 * a page: `fetchAllPages` stops at its cap, far beyond any real tree.
 */
export function searchDocumentFolders(
  search: string | null,
  signal?: AbortSignal,
): Promise<DocumentFolderRef[]> {
  const filters: DocumentFolderFilters = { search }
  return fetchAllPages<DocumentFolderRef>(
    PATH,
    DOCUMENT_FOLDER_RELATION_FIELDS,
    { filters },
    signal,
  )
}

/** The labels of a few known folders: `RelationResolve` shaped, for a filter. */
export function documentFolderDisplayNames(
  ids: string[],
  signal?: AbortSignal,
): Promise<DocumentFolderRef[]> {
  return fetchDisplayNames<DocumentFolderRef>(PATH, ids, signal)
}

export type DocumentFolderDetail = {
  id: string
  name: string
  /** `null` for a folder at the top. */
  parent: DocumentFolderRef | null
  /** The materialized path, `"<root>/<…>/<id>/"`: derived, never written. */
  parent_path: string
  /** ISO 8601 instants. */
  create_date: string
  update_date: string
}

export function fetchDocumentFolder(
  id: string,
  signal?: AbortSignal,
): Promise<DocumentFolderDetail> {
  return apiFetch<DocumentFolderDetail>(detailPath(id), { signal })
}

export interface DocumentFolderCreatePayload {
  name: string
  /** A folder id; `null` or absent for a folder at the top. */
  parent?: string | null
}

export function createDocumentFolder(
  payload: DocumentFolderCreatePayload,
): Promise<DocumentFolderDetail> {
  return postJson<DocumentFolderDetail>(PATH, payload)
}

/**
 * A PATCH body, and only the edited keys: see the PATCH asymmetry in users.ts.
 * Moving a folder IS this update, with `parent`; its documents and subfolders
 * follow it.
 */
export type DocumentFolderUpdatePayload = Partial<DocumentFolderCreatePayload>

export function updateDocumentFolder(
  id: string,
  payload: DocumentFolderUpdatePayload,
): Promise<DocumentFolderDetail> {
  return patchJson<DocumentFolderDetail>(detailPath(id), payload)
}

/** Refused while the folder holds a document or a folder: emptied first. */
export function deleteDocumentFolder(id: string): Promise<void> {
  return apiDelete(detailPath(id))
}
