<script setup lang="ts">
/*
 * The folder panel of the file manager: a PrimeVue <Tree> over
 * `GET /document/folders/tree/`, read whole -- or the tree of `rootId` alone,
 * with none of the folders above it.
 *
 * Router-free, and it holds NO selection: `selectedKey` comes in, `select`
 * goes out, and the file manager turns a pick into the list's invisible folder
 * filters -- the URL is what remembers it. Which node means which filter lives
 * in documentFolderTree.ts.
 *
 * It does own what is done TO the folders, because nothing else on the page
 * needs to know: the "⋮" of a node (new subfolder, edit -- rename or move --,
 * delete) and the "+" of the header, through DocumentFolderFormView in a
 * Dialog; and the drop of dragged documents onto a node, which files them
 * there (`POST /move/`). After either, the tree reloads itself, and `moved`
 * tells the caller its list is stale.
 *
 * The drop target is the node's LABEL, the only part of the row a <Tree> slot
 * draws -- styled to fill the row. PrimeVue's own `droppableNodes` is left off:
 * it moves NODES within the tree, and would take a dragged document for one.
 */
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Menu from 'primevue/menu'
import type { MenuItem } from 'primevue/menuitem'
import Message from 'primevue/message'
import Skeleton from 'primevue/skeleton'
import Tree from 'primevue/tree'
import type { TreeNode } from 'primevue/treenode'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { computed, onMounted, onScopeDispose, ref, shallowRef, useTemplateRef } from 'vue'

import { ApiError } from '@/api/client'
import { can } from '@/auth/permissions'
import {
  deleteDocumentFolder,
  fetchDocumentFolderTree,
  type DocumentFolderDetail,
  type DocumentFolderRef,
  type DocumentFolderTreeNode,
} from '@/resources/documentFolders'
import { moveDocuments } from '@/resources/documents'

import DocumentFolderFormView from './DocumentFolderFormView.vue'
import {
  DOCUMENT_DRAG_TYPE,
  expandedFolderKeys,
  folderEditLabel,
  folderTreeNodes,
  type FolderNode,
  moveTargetFor,
  readDocumentDragData,
} from './documentFolderTree'

const props = withDefaults(
  defineProps<{
    /** Confine the tree to this folder and what is below it. */
    rootId?: string | null
    /** The highlighted node; `null` highlights none. */
    selectedKey?: string | null
  }>(),
  { rootId: null, selectedKey: null },
)

const emit = defineEmits<{
  /** A click on a node: a folder id, or one of the two fixed keys. */
  select: [key: string]
  /** Every settled load: the caller labels its header from it. */
  loaded: [forest: DocumentFolderTreeNode[]]
  /** Documents were dropped on a folder: the caller's list is stale. */
  moved: []
}>()

/** Computeds, not bare `can()` calls: `can()` instantiates the store each time. */
const canCreate = computed(() => can('totem.documentfolder.create'))
const canUpdate = computed(() => can('totem.documentfolder.update'))
const canDelete = computed(() => can('totem.documentfolder.delete'))
/** Moving documents is updating them: the backend's own scope for `/move/`. */
const canMove = computed(() => can('totem.document.update'))

const toast = useToast()
const confirm = useConfirm()

const forest = shallowRef<DocumentFolderTreeNode[]>([])
const loading = ref(false)
const error = ref<string | null>(null)
/** Kept across reloads: a rename must not fold every open folder. */
const expandedKeys = ref<Record<string, boolean>>({})

const nodes = computed<TreeNode[]>(() => folderTreeNodes(forest.value, props.rootId))

/** PrimeVue's shape for one selected key. Read-only: a click only emits. */
const selectionKeys = computed<Record<string, boolean>>(() =>
  props.selectedKey ? { [props.selectedKey]: true } : {},
)

/** The race ticket: see useResourceList. A reload landing late must not win. */
let seq = 0
let inFlight: AbortController | null = null
onScopeDispose(() => inFlight?.abort())

async function reload(): Promise<void> {
  const ticket = ++seq
  inFlight?.abort()
  const controller = new AbortController()
  inFlight = controller
  loading.value = true
  error.value = null
  try {
    const roots = await fetchDocumentFolderTree(props.rootId, controller.signal)
    if (ticket !== seq) return
    forest.value = roots
    // Merged, never replaced: what the user opened stays open.
    expandedKeys.value = {
      ...expandedFolderKeys(roots, props.selectedKey, props.rootId),
      ...expandedKeys.value,
    }
    emit('loaded', roots)
  } catch (caught) {
    if (ticket !== seq) return
    error.value = caught instanceof ApiError ? caught.message : 'Could not load the folders.'
  } finally {
    if (ticket === seq) loading.value = false
  }
}

onMounted(() => {
  void reload()
})

function onSelect(node: TreeNode): void {
  // Opened on a pick: a folder is chosen to see what is in it.
  if (node.children?.length) expandedKeys.value = { ...expandedKeys.value, [node.key]: true }
  emit('select', node.key)
}

// ----------------------------------------------------------- folder dialog

/*
 * The Dialog. `dialogKey` changes on every open so a FRESH form is mounted
 * each time: reusing the previous one would open "New folder" on the draft of
 * the folder edited before.
 */
const dialogVisible = ref(false)
const dialogKey = ref(0)
const dialogTitle = ref('')
const editingId = ref<string | null>(null)
const newParent = ref<DocumentFolderRef | null>(null)
const parentEditable = ref(true)

function openForm(id: string | null, parent: DocumentFolderRef | null, editable = true): void {
  editingId.value = id
  newParent.value = parent
  parentEditable.value = editable
  dialogKey.value += 1
  dialogVisible.value = true
}

/** The "+" of the header: a folder at the top, or under the root when confined. */
function openTopForm(): void {
  const root = props.rootId ? forest.value.find((folder) => folder.id === props.rootId) : null
  openForm(null, root ? { id: root.id, name: root.name } : null)
}

async function onSaved(folder: DocumentFolderDetail, mode: 'create' | 'edit'): Promise<void> {
  dialogVisible.value = false
  if (folder.parent) expandedKeys.value = { ...expandedKeys.value, [folder.parent.id]: true }
  await reload()
  // A new folder is where the user is about to drop or upload something.
  if (mode === 'create') emit('select', folder.id)
}

function remove(node: TreeNode): void {
  confirm.require({
    header: 'Delete this folder?',
    message: `“${node.label}” will be deleted. Only an empty folder can be.`,
    icon: 'pi pi-exclamation-triangle',
    rejectProps: { label: 'Cancel', severity: 'secondary', text: true },
    acceptProps: { label: 'Delete', severity: 'danger' },
    accept: async () => {
      try {
        await deleteDocumentFolder(node.key)
        await reload()
      } catch (caught) {
        toast.add({
          severity: 'error',
          summary: caught instanceof ApiError ? caught.message : 'This folder could not be deleted.',
          life: 8000,
        })
      }
    },
  })
}

// ---------------------------------------------------------------- node menu

/*
 * ONE popup menu for every node, its items rebuilt on each open: a <Menu> per
 * node would mount as many overlays as there are folders.
 */
const menu = useTemplateRef<{ toggle(event: Event): void }>('menu')
const menuItems = ref<MenuItem[]>([])

function nodeMenuItems(node: TreeNode): MenuItem[] {
  const folderId = node.data?.folderId as string | null
  if (!folderId) return []
  const isRoot = node.data?.isRoot === true
  const items: MenuItem[] = []
  if (canCreate.value) {
    items.push({
      label: 'New subfolder',
      icon: 'pi pi-plus',
      command: () => openForm(null, { id: folderId, name: String(node.label) }),
    })
  }
  // A project's folder keeps its project's name: moved, never renamed here.
  const editLabel = folderEditLabel(node.data as FolderNode['data'])
  if (canUpdate.value && editLabel) {
    items.push({
      label: editLabel,
      icon: node.data?.project ? 'pi pi-arrows-alt' : 'pi pi-pencil',
      command: () => openForm(folderId, null, !isRoot),
    })
  }
  // The root of a confined manager is not deleted from inside it, nor a
  // project's folder ever: the backend refuses it, the project is archived.
  if (canDelete.value && !isRoot && !node.data?.project) {
    items.push({ label: 'Delete', icon: 'pi pi-trash', command: () => remove(node) })
  }
  return items
}

function openMenu(event: Event, node: TreeNode): void {
  menuItems.value = nodeMenuItems(node)
  menu.value?.toggle(event)
}

// ------------------------------------------------------------ dropping onto

/** The node under a dragged document, for its outline. */
const dropKey = ref<string | null>(null)

/** Is this a drag of OUR documents, onto a node that is a place? */
function accepts(event: DragEvent, node: TreeNode): boolean {
  return (
    canMove.value &&
    Boolean(event.dataTransfer?.types.includes(DOCUMENT_DRAG_TYPE)) &&
    moveTargetFor(node.key) !== undefined
  )
}

function onDragOver(event: DragEvent, node: TreeNode): void {
  if (!accepts(event, node)) return
  // `preventDefault` is what says "droppable here": without it, no drop fires.
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  dropKey.value = node.key
}

function onDragLeave(event: DragEvent, node: TreeNode): void {
  // Leaving the label for its own "⋮" is not leaving the node.
  const target = event.currentTarget as HTMLElement
  if (event.relatedTarget instanceof Node && target.contains(event.relatedTarget)) return
  if (dropKey.value === node.key) dropKey.value = null
}

async function onDrop(event: DragEvent, node: TreeNode): Promise<void> {
  dropKey.value = null
  const target = moveTargetFor(node.key)
  if (!target || !event.dataTransfer) return
  event.preventDefault()
  const ids = readDocumentDragData(event.dataTransfer.getData(DOCUMENT_DRAG_TYPE))
  if (!ids.length) return
  try {
    await moveDocuments({ id: ids }, target.folder)
    const what = ids.length === 1 ? 'Document' : `${ids.length} documents`
    toast.add({
      severity: 'success',
      summary: target.folder ? `${what} moved to “${node.label}”.` : `${what} taken out of its folder.`,
      life: 3000,
    })
    emit('moved')
  } catch (caught) {
    toast.add({
      severity: 'error',
      summary: caught instanceof ApiError ? caught.message : 'The documents could not be moved.',
      life: 8000,
    })
  }
}

defineExpose({ reload })
</script>

<template>
  <aside class="folders">
    <div class="folders__header">
      <span class="folders__title">Folders</span>
      <Button
        v-if="canCreate"
        icon="pi pi-plus"
        text
        rounded
        size="small"
        severity="secondary"
        aria-label="New folder"
        @click="openTopForm"
      />
    </div>

    <Message v-if="error" severity="error" size="small">
      {{ error }}
      <Button label="Retry" size="small" severity="danger" text @click="reload" />
    </Message>

    <div v-if="loading && !forest.length" class="folders__skeleton">
      <Skeleton v-for="index in 5" :key="index" height="1.5rem" />
    </div>

    <Tree
      v-else-if="!error"
      v-model:expanded-keys="expandedKeys"
      :value="nodes"
      selection-mode="single"
      :selection-keys="selectionKeys"
      class="folders__tree"
      @node-select="onSelect"
    >
      <template #default="{ node }">
        <span
          class="folders__node"
          :class="{ 'folders__node--drop': dropKey === node.key }"
          @dragover="onDragOver($event, node)"
          @dragleave="onDragLeave($event, node)"
          @drop="onDrop($event, node)"
        >
          <span class="folders__label">{{ node.label }}</span>
          <!-- The Projects menu's icon: this folder's name is its project's. -->
          <i
            v-if="node.data?.project"
            class="pi pi-briefcase folders__project"
            :title="`Folder of the project ${node.data.project.code}`"
            :aria-label="`Folder of the project ${node.data.project.code}`"
          />
          <Button
            v-if="node.data?.folderId && (canCreate || canUpdate || canDelete)"
            icon="pi pi-ellipsis-v"
            text
            rounded
            size="small"
            severity="secondary"
            class="folders__menu"
            :aria-label="`Actions on ${node.label}`"
            @click.stop="openMenu($event, node)"
          />
        </span>
      </template>
    </Tree>

    <Menu ref="menu" :model="menuItems" popup />

    <Dialog
      v-model:visible="dialogVisible"
      modal
      :header="dialogTitle"
      :style="{ width: '28rem' }"
    >
      <DocumentFolderFormView
        :key="dialogKey"
        :id="editingId"
        :parent="newParent"
        :parent-editable="parentEditable"
        @saved="onSaved"
        @cancel="dialogVisible = false"
        @title="dialogTitle = $event"
      />
    </Dialog>
  </aside>
</template>

<style scoped>
.folders {
  display: grid;
  align-content: start;
  gap: 0.5rem;
  padding: 0.75rem 0.5rem;
  border: 1px solid var(--app-border);
  border-radius: var(--p-content-border-radius);
  background: var(--app-panel);
}

.folders__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 0.25rem 0 0.5rem;
}

.folders__title {
  font-weight: 600;
}

.folders__skeleton {
  display: grid;
  gap: 0.5rem;
  padding: 0 0.5rem;
}

/* The panel already draws the frame: the tree's own would double it. */
.folders__tree {
  padding: 0;
  border: none;
  background: transparent;
}

/* The label is the drop target and holds the "⋮": stretched over the row. */
.folders__tree :deep(.p-tree-node-label) {
  flex: 1;
  min-width: 0;
}

.folders__node {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  min-height: 1.75rem;
  border-radius: var(--p-content-border-radius);
  outline-offset: 2px;
}

.folders__node--drop {
  outline: 2px dashed var(--p-primary-color);
}

/* Shrinks to its text rather than filling the row: the project icon sits right
   after the name, and the "⋮" is pushed to the end by its own margin. */
.folders__label {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.folders__project {
  flex: none;
  font-size: 0.8rem;
  color: var(--app-muted);
}

/* Shown on the hovered or selected node only: a "⋮" on every line is noise. */
.folders__menu {
  margin-left: auto;
  visibility: hidden;
  width: 1.75rem;
  height: 1.75rem;
}

.folders__tree :deep(.p-tree-node-content:hover) .folders__menu,
.folders__tree :deep(.p-tree-node-content.p-tree-node-selected) .folders__menu,
.folders__menu:focus-visible {
  visibility: visible;
}
</style>
