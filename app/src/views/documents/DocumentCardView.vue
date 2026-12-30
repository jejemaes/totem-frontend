<script setup lang="ts">
/*
 * The documents as cards, on the SAME source as DocumentListView --
 * documentSource.ts: the fetch, the sort, the filters, and the "⋮" (Download,
 * Delete). A switch between the two keeps the filters, and a document does
 * the same things however it is drawn.
 *
 * The cover is the thumbnail the backend made at upload (images and PDFs);
 * anything else -- a text, a spreadsheet, a file whose preview failed -- gets
 * its type's icon, so the grid keeps one height. Router-free like every view:
 * a click on a card emits `open`, and the page decides it is a route push.
 */
import { useTemplateRef } from 'vue'

import CardView from '@/components/card/CardView.vue'
import Field from '@/components/card/Field.vue'
import type { CardRecord } from '@/components/card/fields/types'
import { useRecordFilters } from '@/composables/useRecordFilters'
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
    /** Mirror page and filters in the query string. ONLY the routed page sets it. */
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
  { syncUrl: false, pageSize: 12 },
)

const emit = defineEmits<{
  /** A click on a card: what that means is up to the caller. */
  open: [id: string]
  /** Every settled response, so the caller can show the count in its header. */
  loaded: [total: number]
}>()

// The container's set -- the file manager's, whose folder panel writes its
// invisible keys: its bar writes it, this view reads it (its empty block).
const { filters } = useRecordFilters<DocumentFilters>(DOCUMENT_SOURCE.filterFields, {
  syncUrl: props.syncUrl,
})

/** A card slot is handed a generic record: the helpers below want a document. */
function document(record: CardRecord): DocumentRow {
  return record as DocumentRow
}

/*
 * Declared once, outside the template: an object literal naming a binding is
 * rebuilt on every render, and each new one is a new prop for every card.
 */
const USER_OPTIONS = { relationDisplay: displayUser }

const cards = useTemplateRef<{ reload(): Promise<void> }>('cards')

defineExpose({ reload: (): Promise<void> => cards.value?.reload() ?? Promise.resolve() })
</script>

<template>
  <CardView
    ref="cards"
    :source="DOCUMENT_SOURCE"
    :filters="filters"
    :page-size="pageSize"
    :sync-url="syncUrl"
    :selectable="selectable"
    empty-text="No document."
    @click="emit('open', String($event.id))"
    @loaded="emit('loaded', $event)"
  >
    <template #empty>
      <div class="document-cards__empty">
        <i class="pi pi-folder-open" />
        <p v-if="filters.search">No document matches “{{ filters.search }}”.</p>
        <p v-else>No document yet.</p>
      </div>
    </template>

    <!-- The icon fallback reads the type and the mimetype, hence `fields`. -->
    <template #cover>
      <Field name="thumbnail" :fields="['thumbnail', 'document_type', 'mimetype', 'name']">
        <template #default="{ data, value }">
          <!-- The cover is what a document is grabbed by, to drop it on a folder. -->
          <div
            class="document-cards__cover"
            :class="{ 'document-cards__cover--draggable': draggable }"
            :draggable="draggable ? 'true' : undefined"
            @dragstart="draggable && startDocumentDrag($event, [document(data).id])"
          >
            <img
              v-if="typeof value === 'string' && value"
              :src="value"
              :alt="document(data).name"
              class="document-cards__thumbnail"
              loading="lazy"
            />
            <i v-else :class="documentIcon(document(data))" class="document-cards__icon" />
          </div>
        </template>
      </Field>
    </template>

    <template #title>
      <Field name="name">
        <template #default="{ value }">
          <span class="document-cards__title" :title="String(value ?? '')">{{ value }}</span>
        </template>
      </Field>
    </template>

    <template #content>
      <div class="document-cards__details">
        <Field name="user" widget="many2one" label="User" :options="USER_OPTIONS" />
        <Field name="date" widget="date" label="Date" />
      </div>
    </template>

    <template #footer>
      <Field name="tags" widget="many2many_tags" />
    </template>
  </CardView>
</template>

<style scoped>
.document-cards__cover {
  display: grid;
  place-items: center;
  height: 9rem;
  overflow: hidden;
  background: var(--app-inset);
}

.document-cards__cover--draggable {
  cursor: grab;
}

.document-cards__thumbnail {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.document-cards__icon {
  font-size: 2.5rem;
  color: var(--app-muted);
}

/* One line: a long file name must not make its card taller than the others. */
.document-cards__title {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.document-cards__details {
  display: grid;
  gap: 0.35rem;
}

.document-cards__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 2.5rem 1rem;
  color: var(--app-muted);
}

.document-cards__empty i {
  font-size: 2rem;
  opacity: 0.5;
}

.document-cards__empty p {
  margin: 0;
}
</style>
