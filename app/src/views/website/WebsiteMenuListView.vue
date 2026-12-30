<script setup lang="ts">
/*
 * The website menu table -- and NOTHING that ties it to a route: no
 * useRoute, no RouterLink, no page header. The routed page decides what
 * opening a row means; a Dialog can decide something else. The fetch, the
 * sort, the filters and the row's Delete are WEBSITE_MENU_SOURCE's
 * (websiteMenuSource.ts), the filter bar its container's. See
 * ContactTagListView for the contract in full.
 */
import Button from 'primevue/button'
import { computed, useTemplateRef } from 'vue'

import { can } from '@/auth/permissions'
import Field from '@/components/list/Field.vue'
import ListView from '@/components/list/ListView.vue'
import { useRecordFilters } from '@/composables/useRecordFilters'
import type { WebsiteMenuFilters } from '@/resources/websiteMenus'
import { displayPage } from '@/resources/websitePages'

import { WEBSITE_MENU_SOURCE } from './websiteMenuSource'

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
const canUpdate = computed(() => can('totem.websitemenu.update'))

// The container's set: its bar writes it, this view reads it (its empty block).
const { filters } = useRecordFilters<WebsiteMenuFilters>(
  WEBSITE_MENU_SOURCE.filterFields,
  { syncUrl: props.syncUrl },
)

/*
 * Declared once, outside the template: an object literal naming a binding is
 * rebuilt on every render, and each new one is new props for its <Field> --
 * which re-registers, and re-renders the list (see AccountMovementListView).
 */
const PAGE = { relationDisplay: displayPage }

const list = useTemplateRef<{ reload(): Promise<void> }>('list')

defineExpose({ reload: (): Promise<void> => list.value?.reload() ?? Promise.resolve() })
</script>

<template>
  <ListView
    ref="list"
    :source="WEBSITE_MENU_SOURCE"
    :filters="filters"
    :page-size="pageSize"
    :sync-url="syncUrl"
    storage-key="website-menus"
    @loaded="emit('loaded', $event)"
  >
    <template #empty>
      <div class="table-empty">
        <i class="pi pi-sitemap" />
        <p v-if="filters.search">No menu item matches “{{ filters.search }}”.</p>
        <p v-else>No menu item yet.</p>
      </div>
    </template>

    <Field name="name" label="Name" sortable />

    <!-- Not sortable: the backend orders through `model._meta.get_field()`,
         which a relation would not survive. A page has a `title`, not a
         `name`: without `displayPage` the cell would show its id. -->
    <Field name="page" widget="many2one" label="Page" :options="PAGE" />

    <Field name="link" label="Link">
      <template #default="{ value }">
        <span v-if="value" class="menu-cell__link">{{ value }}</span>
        <span v-else class="muted">—</span>
      </template>
    </Field>

    <Field name="sequence" widget="integer" label="Sequence" sortable :width="10" />

    <Field name="parent" widget="many2one" label="Parent" />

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

/* A URL is not prose: it must be readable character by character, and it must
   not stretch the column. */
.menu-cell__link {
  font-family: ui-monospace, monospace;
  font-size: 0.85rem;
  word-break: break-all;
}
</style>
