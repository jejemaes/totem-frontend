/*
 * The folder panel of the file manager, with no dependency on Vue: which node
 * stands for which filter, where an upload goes, where a drop moves to.
 *
 * The SELECTED folder is not state of its own. It is read back from the two
 * invisible filters of documentSource.ts -- `folder` and `folder_tree` --
 * because those are what the list sends and what the URL keeps; a separate
 * "selected node" would be a second truth, wrong after a Back or a shared link.
 * A click writes the filters, and the highlight follows them:
 *
 *   node             filters                          shows
 *   All documents    folder_tree = root (or nothing)  every document under the root
 *   No folder        folder = null-token              the documents filed nowhere
 *   a folder         folder = [id]                    its documents, NOT its subfolders'
 *
 * A folder shows only what is filed DIRECTLY in it: `folder`, never
 * `folder_tree`, which is kept for "All documents" of a rooted manager.
 *
 * ROOTED (`rootId`): the manager is confined to one folder's tree. The panel
 * draws that folder and what is below, never its parents; "No folder" is not
 * offered -- a document filed nowhere is outside every tree -- and "All
 * documents" means everything under the root, so it is `folder_tree = root`,
 * never an unfiltered list that would leak the rest of the documents.
 */

import type { Crumb } from '@/components/breadcrumbs'
import { NULL_FILTER_VALUE } from '@/components/filters/filters'
import type { DocumentFolderTreeNode } from '@/resources/documentFolders'

/** The keys of the two nodes that are not folders. A ULID can never be either. */
export const ALL_DOCUMENTS_KEY = '__all__'
export const NO_FOLDER_KEY = '__none__'

/**
 * A node as PrimeVue's `<Tree>` reads it: `key`, `label`, `icon`, `children`.
 * A `type`, not an `interface`: only an alias gets the implicit index signature
 * PrimeVue's `TreeNode` declares.
 */
export type FolderNode = {
  key: string
  label: string
  icon: string
  children?: FolderNode[]
  data: {
    /** The folder's id; null for the two fixed nodes. */
    folderId: string | null
    /** The root of a rooted manager: neither moved nor deleted from here. */
    isRoot: boolean
    /**
     * The project that generated the folder, or `null`: its name is locked.
     * The panel marks it with the Projects icon and offers no rename.
     */
    project: { code: string; name: string } | null
  }
}

/**
 * What the node menu's edit entry says, or `null` for none: a rooted manager's
 * root cannot be moved, a project's folder cannot be renamed -- both, and
 * there is nothing left to edit. Its form opens with the same limits
 * (`parentEditable`, and a name readonly on a project's folder).
 */
export function folderEditLabel(data: FolderNode['data']): string | null {
  const renamable = data.project === null
  if (data.isRoot) return renamable ? 'Rename' : null
  return renamable ? 'Rename or move' : 'Move'
}

function folderNode(folder: DocumentFolderTreeNode, rootId: string | null): FolderNode {
  return {
    key: folder.id,
    label: folder.name,
    icon: 'pi pi-folder',
    children: folder.children.map((child) => folderNode(child, rootId)),
    data: {
      folderId: folder.id,
      isRoot: folder.id === rootId,
      project: folder.project ? { code: folder.project.code, name: folder.project.name } : null,
    },
  }
}

/** The fixed nodes first, then the folders as `/tree/` answered them. */
export function folderTreeNodes(
  forest: readonly DocumentFolderTreeNode[],
  rootId: string | null,
): FolderNode[] {
  const fixed: FolderNode[] = [
    {
      key: ALL_DOCUMENTS_KEY,
      label: 'All documents',
      icon: 'pi pi-inbox',
      data: { folderId: null, isRoot: false, project: null },
    },
  ]
  if (!rootId) {
    fixed.push({
      key: NO_FOLDER_KEY,
      label: 'No folder',
      icon: 'pi pi-question-circle',
      data: { folderId: null, isRoot: false, project: null },
    })
  }
  return [...fixed, ...forest.map((folder) => folderNode(folder, rootId))]
}

/** The folder filters as they may arrive: typed, or as raw URL strings. */
export interface FolderFilterValues {
  folder?: unknown
  folder_tree?: unknown
}

/** A multi-valued filter's items, whichever shape it arrived in. */
function items(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).filter((item) => item !== '')
  if (typeof value === 'string') return value.split(',').filter((item) => item !== '')
  return []
}

function blank(value: unknown): boolean {
  return items(value).length === 0
}

/**
 * The node the filters describe, or `null` when none does -- several folders
 * picked, a `folder_tree` that is not the root: a link built by hand. Nothing
 * is highlighted then, rather than a node that would lie about the list.
 */
export function selectedFolderKey(
  filters: FolderFilterValues,
  rootId: string | null,
): string | null {
  const folders = items(filters.folder)
  const tree = items(filters.folder_tree)

  if (tree.length) {
    return folders.length === 0 && rootId !== null && tree[0] === rootId
      ? ALL_DOCUMENTS_KEY
      : null
  }
  if (folders.length === 1) {
    if (folders[0] === NULL_FILTER_VALUE) return rootId ? null : NO_FOLDER_KEY
    return folders[0] ?? null
  }
  if (folders.length > 1) return null
  // Nothing at all: the whole base unrooted; a rooted manager re-seeds it.
  return rootId ? null : ALL_DOCUMENTS_KEY
}

/** The patch a click on `key` writes, BOTH keys always: the other one is cleared. */
export function folderFiltersFor(
  key: string,
  rootId: string | null,
): { folder: string[] | null; folder_tree: string | null } {
  if (key === ALL_DOCUMENTS_KEY) return { folder: null, folder_tree: rootId }
  if (key === NO_FOLDER_KEY) return { folder: [NULL_FILTER_VALUE], folder_tree: null }
  return { folder: [key], folder_tree: null }
}

/**
 * What a rooted manager must write before its list loads, or `null` when the
 * filters already confine it. Left blank, the folder filters would mean "every
 * document": the list would leak what lies outside the root.
 */
export function rootedFolderFilters(
  filters: FolderFilterValues,
  rootId: string | null,
): { folder: null; folder_tree: string } | null {
  if (!rootId || !blank(filters.folder) || !blank(filters.folder_tree)) return null
  return { folder: null, folder_tree: rootId }
}

/** What the file manager's caller labels its header with, and files an upload in. */
export interface FileManagerSelection {
  /** "All documents", "No folder", or the folder's path from the top. */
  label: string
  /** The folder an upload is filed in; `null` for none. */
  uploadFolder: string | null
  /** The folder's path from the top, for the caller's breadcrumbs: see folderSteps. */
  steps: FolderStep[]
}

/**
 * One folder of the selected one's path, and the query string that selects
 * it -- the panel's own filters (`folderFiltersFor`) as the list writes them
 * in the URL: a list joined by commas, nothing for a blank key.
 */
export interface FolderStep {
  label: string
  query: Record<string, string>
}

function folderQuery(key: string, rootId: string | null): Record<string, string> {
  const query: Record<string, string> = {}
  for (const [name, value] of Object.entries(folderFiltersFor(key, rootId))) {
    const joined = items(value).join(',')
    if (joined) query[name] = joined
  }
  return query
}

/**
 * The path of the selected node, top first: every folder down to it, or "No
 * folder" alone. Empty for "All documents", for several folders, and for a
 * folder the panel has not loaded or no longer holds -- the caller then has
 * no folder to name, only its list.
 */
export function folderSteps(
  forest: readonly DocumentFolderTreeNode[],
  key: string | null,
  rootId: string | null,
): FolderStep[] {
  if (key === null || key === ALL_DOCUMENTS_KEY) return []
  if (key === NO_FOLDER_KEY) return [{ label: 'No folder', query: folderQuery(key, rootId) }]
  const path = folderPath(forest, key) ?? []
  return path.map((folder) => ({ label: folder.name, query: folderQuery(folder.id, rootId) }))
}

/**
 * The trail a document opened from the list should show to get back:
 * `Documents / Invoices / 2026`, each step leading to that folder's content.
 * The list's own step leads to every document; the last one is `current` --
 * the address as it stands, with its page, sort and search -- since it is
 * where the user was. No folder to name: the list alone, at `current`, as
 * every other list's crumb.
 *
 * `href` turns a folder's query into an address of the list -- the page's
 * business, which owns the router and the other keys (`view_type`).
 */
export function folderCrumbs(
  listLabel: string,
  steps: readonly FolderStep[],
  href: (query: Record<string, string>) => string,
  current: string,
): Crumb[] {
  if (steps.length === 0) return [{ label: listLabel, to: current }]
  return [
    { label: listLabel, to: href({}) },
    ...steps.slice(0, -1).map((step) => ({ label: step.label, to: href(step.query) })),
    { label: steps[steps.length - 1].label, to: current },
  ]
}

/**
 * The folder an upload files into: the selected one; the root on "All
 * documents" of a rooted manager; none on "All documents" or "No folder" of
 * an unrooted one. An unknown selection falls back like "All documents".
 */
export function uploadFolderFor(key: string | null, rootId: string | null): string | null {
  if (key === null || key === ALL_DOCUMENTS_KEY) return rootId
  if (key === NO_FOLDER_KEY) return null
  return key
}

/**
 * Where a drop on `key` files the documents: a folder, or none on "No
 * folder". `undefined` on "All documents", which is not a place: a document
 * dropped there would have to go SOMEWHERE, and none of the answers is obvious.
 */
export function moveTargetFor(key: string): { folder: string | null } | undefined {
  if (key === ALL_DOCUMENTS_KEY) return undefined
  if (key === NO_FOLDER_KEY) return { folder: null }
  return { folder: key }
}

/** The folders from the top of the tree down to `id`, both ends included; `null` if absent. */
export function folderPath(
  forest: readonly DocumentFolderTreeNode[],
  id: string,
): DocumentFolderTreeNode[] | null {
  for (const folder of forest) {
    if (folder.id === id) return [folder]
    const below = folderPath(folder.children, id)
    if (below) return [folder, ...below]
  }
  return null
}

/**
 * The nodes to expand so `selected` is visible, plus the root of a rooted
 * manager: a single top folder drawn closed would show a panel of one line.
 */
export function expandedFolderKeys(
  forest: readonly DocumentFolderTreeNode[],
  selected: string | null,
  rootId: string | null,
): Record<string, boolean> {
  const keys: Record<string, boolean> = {}
  if (rootId) keys[rootId] = true
  const path = selected ? folderPath(forest, selected) : null
  for (const folder of path?.slice(0, -1) ?? []) keys[folder.id] = true
  return keys
}

// ------------------------------------------------------------- drag and drop

/**
 * The type a dragged document is carried under. A type of our own, not
 * `text/plain`: a drop of text from another page, or of a file from the
 * desktop, must not be read as ids, and `dragover` can only see TYPES -- the
 * data itself is unreadable until the drop.
 */
export const DOCUMENT_DRAG_TYPE = 'application/x-totem-documents'

/** What `dataTransfer.setData` carries: the ids, as JSON. */
export function documentDragData(ids: readonly string[]): string {
  return JSON.stringify(ids)
}

/**
 * Called by the dragged card or row. `move`, so the cursor does not promise a
 * copy -- a document is in one folder at most.
 */
export function startDocumentDrag(event: DragEvent, ids: readonly string[]): void {
  if (!event.dataTransfer) return
  event.dataTransfer.setData(DOCUMENT_DRAG_TYPE, documentDragData(ids))
  event.dataTransfer.effectAllowed = 'move'
}

/** The ids back from a drop; `[]` for anything that is not a list of strings. */
export function readDocumentDragData(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.every((item) => typeof item === 'string')
      ? parsed
      : []
  } catch {
    return []
  }
}
