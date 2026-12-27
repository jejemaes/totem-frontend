<script setup lang="ts">
/*
 * The website page table -- and NOTHING that ties it to a route: no
 * useRoute, no RouterLink, no page header. The routed page decides what
 * opening a row means; a Dialog can decide something else. The fetch, the
 * sort, the filters and the row's Delete are WEBSITE_PAGE_SOURCE's
 * (websitePageSource.ts), the filter bar its container's. See
 * ContactTagListView for the contract in full.
 */
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import { computed, useTemplateRef } from 'vue'

import { can } from '@/auth/permissions'
import EmptyState from '@/components/EmptyState.vue'
import Field from '@/components/list/Field.vue'
import ListView from '@/components/list/ListView.vue'
import { useRecordFilters } from '@/composables/useRecordFilters'
import type { WebsitePageFilters } from '@/resources/websitePages'

import { WEBSITE_PAGE_SOURCE } from './websitePageSource'

const props = withDefaults(
  defineProps<{
    /** Mirror page, sort and filters in the query string. ONLY the routed page sets it. */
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

/** A computed, not a bare `can()` call: see ContactListView. */
const canUpdate = computed(() => can('totem.websitepage.update'))

// The container's set: its bar writes it, this view reads it (its empty block).
const { filters } = useRecordFilters<WebsitePageFilters>(
  WEBSITE_PAGE_SOURCE.filterFields,
  { syncUrl: props.syncUrl },
)

const list = useTemplateRef<{ reload(): Promise<void> }>('list')

defineExpose({ reload: (): Promise<void> => list.value?.reload() ?? Promise.resolve() })
</script>

<template>
  <ListView
    ref="list"
    :source="WEBSITE_PAGE_SOURCE"
    :filters="filters"
    :page-size="pageSize"
    :sync-url="syncUrl"
    storage-key="website-pages"
    @loaded="emit('loaded', $event)"
  >
    <template #empty>
      <EmptyState icon="pi pi-file" noun="page" :search="filters.search" />
    </template>

    <Field name="title" label="Title" sortable />

    <Field name="slug" label="Slug" sortable :options="{ styling: 'code' }">
      <template #default="{ value }">/{{ value }}</template>
    </Field>

    <Field name="is_published" label="Published" sortable :width="12">
      <template #default="{ value }">
        <Tag :value="value ? 'Published' : 'Draft'" :severity="value ? 'success' : 'secondary'" />
      </template>
    </Field>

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

