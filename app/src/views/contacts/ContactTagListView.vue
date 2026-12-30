<script setup lang="ts">
/*
 * The contact tag table -- and NOTHING that ties it to a route: no useRoute,
 * no RouterLink, no page header. That is what lets the same table sit on
 * /contact-tags and inside a Dialog. Navigation is the caller's call: the view
 * only says "this row was opened", and the page decides that means a route
 * push carrying the query string along.
 *
 * The table itself is a <ListView>: this file declares the columns and the
 * row's buttons, and nothing of the paging, sorting, column menu or error
 * handling, which every list shares. The fetch, the sort and the filters are
 * CONTACT_TAG_SOURCE's (contactTagSource.ts), and the filter bar is drawn by
 * the container the page mounts this view in (RecordBrowser).
 */
import Button from 'primevue/button'
import { computed, useTemplateRef } from 'vue'

import { can } from '@/auth/permissions'
import Field from '@/components/list/Field.vue'
import ListView from '@/components/list/ListView.vue'
import { useRecordFilters } from '@/composables/useRecordFilters'
import type { ContactTagFilters } from '@/resources/contactTags'

import { CONTACT_TAG_SOURCE } from './contactTagSource'

const props = withDefaults(
  defineProps<{
    /**
     * Mirror page, sort and filters in the query string. ONLY the routed page
     * turns this on: a table in a modal writing the host page's URL would
     * fight that page's own list over the same keys.
     */
    syncUrl?: boolean
    pageSize?: number
  }>(),
  { syncUrl: false, pageSize: 10 },
)

const emit = defineEmits<{
  /** The edit button of a row: what that means is up to the caller. */
  open: [id: string]
  /** Every settled response, so the caller can show the count in its header. */
  loaded: [total: number]
}>()

/** Computeds, not bare `can()` calls: see ContactListView. */
const canUpdate = computed(() => can('totem.contacttag.update'))

// The container's set: its bar writes it, this view reads it (its empty block).
const { filters } = useRecordFilters<ContactTagFilters>(
  CONTACT_TAG_SOURCE.filterFields,
  { syncUrl: props.syncUrl },
)

const list = useTemplateRef<{ reload(): Promise<void> }>('list')

defineExpose({ reload: (): Promise<void> => list.value?.reload() ?? Promise.resolve() })
</script>

<template>
  <ListView
    ref="list"
    :source="CONTACT_TAG_SOURCE"
    :filters="filters"
    :page-size="pageSize"
    :sync-url="syncUrl"
    storage-key="contact-tags"
    @loaded="emit('loaded', $event)"
  >
    <template #empty>
      <div class="table-empty">
        <i class="pi pi-tags" />
        <p v-if="filters.search">No tag matches “{{ filters.search }}”.</p>
        <p v-else>No tag yet.</p>
      </div>
    </template>

    <Field name="name" label="Name" sortable />
    <Field name="color" widget="color" label="Colour" sortable :width="15" />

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
</template>

<style scoped>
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
