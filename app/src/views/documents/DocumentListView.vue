<script setup lang="ts">
/*
 * The documents as a table, on the SAME source as DocumentCardView --
 * documentSource.ts: the fetch, the sort, the filters, the row actions
 * (Download, Delete). A switch between the two keeps the filters, and a
 * document does the same things however it is drawn. Router-free like every
 * view: see ContactTagListView for the contract.
 */
import Button from 'primevue/button'
import { computed, useTemplateRef } from 'vue'

import { can } from '@/auth/permissions'
import { formatFileSize } from '@/components/fileSize'
import Field from '@/components/list/Field.vue'
import type { ListRow } from '@/components/list/fields/types'
import ListView from '@/components/list/ListView.vue'
import { useRecordFilters } from '@/composables/useRecordFilters'
import { displayContact } from '@/resources/contacts'
import {
  documentIcon,
  type DocumentFilters,
  type DocumentRow,
} from '@/resources/documents'
import { displayUser } from '@/resources/users'

import { DOCUMENT_SOURCE } from './documentSource'
import { startDocumentDrag } from './documentFolderTree'

const props = withDefaults(
  defineProps<{
    /** Mirror page, sort and filters in the query string. ONLY the routed page sets it. */
    syncUrl?: boolean
    pageSize?: number
    /** Each document can be dragged onto a folder of the panel. OFF by default. */
    draggable?: boolean
    /**
     * A checkbox per document, for the selection bar of the container above
     * (the file manager's Move). OFF by default.
     */
    selectable?: boolean
  }>(),
  { syncUrl: false, pageSize: 10 },
)

const emit = defineEmits<{
  /** The edit button of a row: what that means is up to the caller. */
  open: [id: string]
  /** Every settled response, so the caller can show the count in its header. */
  loaded: [total: number]
}>()

/** A computed, not a bare `can()` call: see ContactListView. */
const canUpdate = computed(() => can('totem.document.update'))

// The container's set -- the file manager's, whose folder panel writes its
// invisible keys: its bar writes it, this view reads it (its empty block).
const { filters } = useRecordFilters<DocumentFilters>(DOCUMENT_SOURCE.filterFields, {
  syncUrl: props.syncUrl,
})

/** A <Field> slot is handed a generic row: the helpers below want a document. */
function document(row: ListRow): DocumentRow {
  return row as DocumentRow
}

/*
 * Declared once, outside the template: an object literal naming a binding is
 * rebuilt on every render, and each new one is new props for its <Field> --
 * which re-registers, and re-renders the list (see AccountMovementListView).
 */
const USER = { relationDisplay: displayUser }
const CONTACT = { relationDisplay: displayContact }

const list = useTemplateRef<{ reload(): Promise<void> }>('list')

defineExpose({ reload: (): Promise<void> => list.value?.reload() ?? Promise.resolve() })
</script>

<template>
  <div class="documents">
    <ListView
      ref="list"
      :source="DOCUMENT_SOURCE"
      :filters="filters"
      :page-size="pageSize"
      :sync-url="syncUrl"
      :selectable="selectable"
      storage-key="documents"
      @loaded="emit('loaded', $event)"
    >
      <template #empty>
        <div class="table-empty">
          <i class="pi pi-folder-open" />
          <p v-if="filters.search">No document matches “{{ filters.search }}”.</p>
          <p v-else>No document yet.</p>
        </div>
      </template>

      <!-- The icon reads the type and the mimetype, hence `fields`. -->
      <Field name="name" label="Name" sortable :fields="['name', 'document_type', 'mimetype']">
        <template #default="{ row }">
          <div
            class="document-cell"
            :class="{ 'document-cell--draggable': draggable }"
            :draggable="draggable ? 'true' : undefined"
            @dragstart="draggable && startDocumentDrag($event, [document(row).id])"
          >
            <i :class="documentIcon(document(row))" class="document-cell__icon" />
            <span class="document-cell__name">{{ document(row).name }}</span>
          </div>
        </template>
      </Field>

      <Field name="size" label="Size" sortable align="end" :width="10">
        <template #default="{ value }">
          <div class="size">{{ formatFileSize(value) ?? '—' }}</div>
        </template>
      </Field>

      <Field name="date" widget="date" label="Date" sortable :width="12" />

      <Field
        name="user"
        widget="many2one"
        label="User"
        :options="USER"
      />

      <Field
        name="contact"
        widget="many2one"
        label="Contact"
        :options="CONTACT"
      />

      <!-- A relation: the backend cannot order on it. -->
      <Field name="tags" widget="many2many_tags" label="Tags" />

      <Field name="folder" widget="many2one" label="Folder" />

      <template #actions="{ row }">
        <Button
          v-if="canUpdate"
          icon="pi pi-pencil"
          text
          rounded
          severity="secondary"
          aria-label="Edit"
          @click="emit('open', row.id)"
        />
      </template>
    </ListView>
  </div>
</template>

<style scoped>
.documents {
  display: grid;
  gap: 0.75rem;
}

.document-cell {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.document-cell--draggable {
  cursor: grab;
}

.document-cell__icon {
  color: var(--app-muted);
}

.document-cell__name {
  font-weight: 500;
}

/* Right-aligned with tabular digits: a size column is scanned by magnitude. */
.size {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.table-empty {
  display: grid;
  justify-items: center;
  gap: 0.5rem;
  padding: 2rem 0;
  color: var(--app-muted);
}

.table-empty i {
  font-size: 1.5rem;
}
</style>
