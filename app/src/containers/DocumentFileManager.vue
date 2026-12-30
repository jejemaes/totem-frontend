<script setup lang="ts">
/*
 * The file manager: the folder panel on the left, the documents of the
 * selected folder on the right -- as cards or as a table, whichever the caller
 * says (`viewType`: the page owns `?view_type=`, as on every switchable page).
 *
 * A container with behaviour of its own, around the generic RecordBrowser --
 * which draws the filter bar and mounts the cards or the table. Router-free
 * like every container. The selected folder is NOT state of its own: it is the
 * two INVISIBLE filters of documentSource.ts, `folder` and `folder_tree`, in a
 * filter set created HERE and handed to RecordBrowser (`filter`) -- one set
 * the panel writes, the bar edits and the mounted view sends. So the view's
 * `useResourceList` stays the one writer of the URL, a folder survives a
 * switch between cards and table, a Back or an F5, and the dialog's Apply and
 * Clear leave it alone. A prop `folder` on the views would have been a second
 * source of truth that the query string knows nothing about.
 *
 * `rootFolderId` confines the manager to one folder's tree: the panel draws it
 * and what is below, never its parents, and "All documents" means everything
 * under it (see documentFolderTree.ts). It is read for the component's whole
 * life -- a caller changing it keys the component.
 *
 * The bulk MOVE is added here, not in documentSource.ts: its `run` opens a
 * Dialog (DocumentMoveView) and waits on it, and a source is data, with no
 * Dialog to open. The manager hands RecordBrowser the source WITH that
 * selection action, and makes the views `selectable` for it. Cancelling the
 * Dialog throws ActionCancelled: the run is skipped, the selection kept.
 *
 * Without `totem.documentfolder.read` there is no panel, and no dragging onto
 * it: the documents alone, which a role without folders still reads -- rather
 * than a panel that answers 403 above them.
 */
import Dialog from 'primevue/dialog'
import { useToast } from 'primevue/usetoast'
import { computed, ref, shallowRef, useTemplateRef, watch } from 'vue'

import { can } from '@/auth/permissions'
import { ActionCancelled, type SelectionAction } from '@/components/actions/actions'
import type { RecordSource } from '@/components/records/recordSource'
import { useFilter } from '@/composables/useFilter'
import type { DocumentFolderTreeNode } from '@/resources/documentFolders'
import type { DocumentFilters, DocumentRow } from '@/resources/documents'
import DocumentCardView from '@/views/documents/DocumentCardView.vue'
import {
  ALL_DOCUMENTS_KEY,
  folderFiltersFor,
  folderPath,
  folderSteps,
  NO_FOLDER_KEY,
  rootedFolderFilters,
  selectedFolderKey,
  uploadFolderFor,
  type FileManagerSelection,
} from '@/views/documents/documentFolderTree'
import DocumentFolderTreeView from '@/views/documents/DocumentFolderTreeView.vue'
import DocumentListView from '@/views/documents/DocumentListView.vue'
import DocumentMoveView from '@/views/documents/DocumentMoveView.vue'
import { DOCUMENT_SOURCE } from '@/views/documents/documentSource'

import RecordBrowser from './RecordBrowser.vue'

const props = withDefaults(
  defineProps<{
    /** The top of the tree shown; `null` for every folder. Read once. */
    rootFolderId?: string | null
    viewType?: 'card' | 'list'
    /** Mirror the folder, page and filters in the query string. ONLY the routed page sets it. */
    syncUrl?: boolean
  }>(),
  { rootFolderId: null, viewType: 'card', syncUrl: false },
)

const emit = defineEmits<{
  /** A click on a document: what that means is up to the caller. */
  open: [id: string]
  /** Every settled response, so the caller can show the count in its header. */
  loaded: [total: number]
  /** On every change of folder, and once at the start. */
  selection: [selection: FileManagerSelection]
}>()

const rootId = props.rootFolderId

/** A computed, not a bare `can()` call: `can()` instantiates the store each time. */
const canReadFolders = computed(() => can('totem.documentfolder.read'))

const filter = useFilter<DocumentFilters>(DOCUMENT_SOURCE.filterFields, {
  syncUrl: props.syncUrl,
})

/*
 * A confined manager must never send blank folder filters: they would mean
 * every document in the base. Written before the list exists -- so its first
 * request is already confined -- and again whenever something blanks them: a
 * menu click lands on the bare path, and the list re-reads the URL.
 */
function confine(): void {
  const patch = rootedFolderFilters(filter.filters, rootId)
  if (patch) filter.updateFilters(patch)
}
confine()
watch(() => [filter.filters.folder, filter.filters.folder_tree], confine)

const selectedKey = computed(() => selectedFolderKey(filter.filters, rootId))

function select(key: string): void {
  filter.updateFilters(folderFiltersFor(key, rootId))
}

const forest = shallowRef<DocumentFolderTreeNode[]>([])

function onFoldersLoaded(roots: DocumentFolderTreeNode[]): void {
  forest.value = roots
  // The selected folder was just deleted, or a link named one that is gone
  // (or outside the root): back to every document rather than a list that
  // matches nothing under a highlight that matches no node.
  const key = selectedKey.value
  if (key && key !== ALL_DOCUMENTS_KEY && key !== NO_FOLDER_KEY && !folderPath(roots, key)) {
    select(ALL_DOCUMENTS_KEY)
  }
}

const selection = computed<FileManagerSelection>(() => {
  const key = selectedKey.value
  let label = 'Several folders'
  if (key === ALL_DOCUMENTS_KEY) label = 'All documents'
  else if (key === NO_FOLDER_KEY) label = 'No folder'
  else if (key) {
    const path = folderPath(forest.value, key)
    label = path ? path.map((folder) => folder.name).join(' / ') : '…'
  }
  return {
    label,
    uploadFolder: uploadFolderFor(key, rootId),
    steps: folderSteps(forest.value, key, rootId),
  }
})

watch(selection, (next) => emit('selection', next), { immediate: true })

// ------------------------------------------------------------------- move

const toast = useToast()

/** A computed, not a bare `can()` call: `can()` instantiates the store each time. */
const canMove = computed(() => can('totem.document.update'))

/** What the open Dialog moves -- `null` while it is closed. */
const moveFilter = shallowRef<DocumentFilters | null>(null)
const moveVisible = ref(false)
/** Remounts DocumentMoveView per open: a cancelled pick never pre-fills the next. */
const moveKey = ref(0)
const moveTitle = ref('Move documents')

/** The run waiting on the Dialog: settled by its Move, or by its closing. */
let pending: { resolve: () => void; reject: (reason: unknown) => void } | null = null

function openMove(filter: DocumentFilters): Promise<void> {
  moveFilter.value = filter
  moveKey.value += 1
  moveVisible.value = true
  return new Promise((resolve, reject) => {
    pending = { resolve, reject }
  })
}

/** The folder's path in the panel, for the toast; the panel may not be loaded. */
function folderLabel(folder: string): string {
  const path = folderPath(forest.value, folder)
  return path ? path.map((node) => node.name).join(' / ') : 'the folder'
}

function onMoved(folder: string | null): void {
  toast.add({
    severity: 'success',
    summary: folder
      ? `Documents moved to “${folderLabel(folder)}”.`
      : 'Documents taken out of their folder.',
    life: 3000,
  })
  pending?.resolve()
  pending = null
  moveVisible.value = false
}

/** Cancel, Escape, the cross or a click outside: the run is skipped, the selection kept. */
function onMoveHidden(): void {
  pending?.reject(new ActionCancelled())
  pending = null
}

/** `reload`: the moved documents may leave the folder shown. */
const MOVE: SelectionAction<DocumentFilters> = {
  key: 'move',
  label: 'Move…',
  icon: 'pi pi-folder-open',
  permission: 'totem.document.update',
  reload: true,
  run: (filter) => openMove(filter),
}

/** Read once by RecordBrowser, like the source it extends. */
const SOURCE: RecordSource<DocumentRow, DocumentFilters> = {
  ...DOCUMENT_SOURCE,
  selectionActions: [...(DOCUMENT_SOURCE.selectionActions ?? []), MOVE],
}

/** Whichever view is mounted: both expose `reload`. */
const view = useTemplateRef<{ reload(): Promise<void> }>('view')

defineExpose({ reload: (): Promise<void> => view.value?.reload() ?? Promise.resolve() })
</script>

<template>
  <div class="file-manager" :class="{ 'file-manager--flat': !canReadFolders }">
    <DocumentFolderTreeView
      v-if="canReadFolders"
      class="file-manager__folders"
      :root-id="rootId"
      :selected-key="selectedKey"
      @select="select"
      @loaded="onFoldersLoaded"
      @moved="view?.reload()"
    />

    <!-- One at a time, with `v-if`: only the mounted view writes the query string. -->
    <div class="file-manager__documents">
      <RecordBrowser
        ref="view"
        :source="SOURCE"
        :filter="filter"
        :view-type="viewType"
        :sync-url="syncUrl"
        search-placeholder="Search a name…"
      >
        <template #card>
          <DocumentCardView
            :draggable="canReadFolders"
            :selectable="canMove"
            @open="emit('open', $event)"
            @loaded="emit('loaded', $event)"
          />
        </template>
        <template #list>
          <DocumentListView
            :draggable="canReadFolders"
            :selectable="canMove"
            @open="emit('open', $event)"
            @loaded="emit('loaded', $event)"
          />
        </template>
      </RecordBrowser>
    </div>

    <Dialog
      v-model:visible="moveVisible"
      modal
      :header="moveTitle"
      :style="{ width: '32rem' }"
      @hide="onMoveHidden"
    >
      <DocumentMoveView
        v-if="moveFilter"
        :key="moveKey"
        :filter="moveFilter"
        @saved="onMoved"
        @cancel="moveVisible = false"
        @title="moveTitle = $event"
      />
    </Dialog>
  </div>
</template>

<style scoped>
.file-manager {
  display: grid;
  grid-template-columns: 16rem minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}

/* Kept in view while the documents scroll: it is where they are dropped. */
.file-manager--flat {
  grid-template-columns: minmax(0, 1fr);
}

.file-manager__folders {
  position: sticky;
  top: 1rem;
  max-height: calc(100vh - var(--topbar-height) - 2rem);
  overflow: auto;
}

.file-manager__documents {
  min-width: 0;
}

/* Under 64rem the panel goes above the documents, and stops following them. */
@media (max-width: 64rem) {
  .file-manager {
    grid-template-columns: minmax(0, 1fr);
  }

  .file-manager__folders {
    position: static;
    max-height: 20rem;
  }
}
</style>
