<script setup lang="ts">
/*
 * The accounting category table -- and NOTHING that ties it to a route. The
 * fetch, the sort, the filters and the row's Delete are
 * ACCOUNT_CATEGORY_SOURCE's (accountCategorySource.ts), the filter bar its
 * container's. See ContactTagListView for the contract in full.
 */
import Button from 'primevue/button'
import { computed, useTemplateRef } from 'vue'

import { can } from '@/auth/permissions'
import EmptyState from '@/components/EmptyState.vue'
import Field from '@/components/list/Field.vue'
import ListView from '@/components/list/ListView.vue'
import { useRecordFilters } from '@/composables/useRecordFilters'
import type { AccountCategoryFilters } from '@/resources/accountCategories'
import { displayAccount } from '@/resources/accounts'

import { ACCOUNT_CATEGORY_SOURCE } from './accountCategorySource'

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
const canUpdate = computed(() => can('totem.accountcategory.update'))

// The container's set: its bar writes it, this view reads it (its empty block).
const { filters } = useRecordFilters<AccountCategoryFilters>(
  ACCOUNT_CATEGORY_SOURCE.filterFields,
  { syncUrl: props.syncUrl },
)

/*
 * Declared once, outside the template: an object literal naming a binding is
 * rebuilt on every render, and each new one is new props for its <Field> --
 * which re-registers, and re-renders the list (see AccountMovementListView).
 * No owner means usable everywhere: the placeholder says so rather than leave
 * a hole.
 */
const ACCOUNT = { relationDisplay: displayAccount, placeholder: 'General' }

const list = useTemplateRef<{ reload(): Promise<void> }>('list')

defineExpose({ reload: (): Promise<void> => list.value?.reload() ?? Promise.resolve() })
</script>

<template>
  <ListView
    ref="list"
    :source="ACCOUNT_CATEGORY_SOURCE"
    :filters="filters"
    :page-size="pageSize"
    :sync-url="syncUrl"
    storage-key="account-categories"
    @loaded="emit('loaded', $event)"
  >
    <template #empty>
      <EmptyState icon="pi pi-tags" noun="category" :search="filters.search" />
    </template>

    <Field name="name" label="Name" sortable />

    <Field name="color" widget="color" label="Colour" sortable :width="10" />

    <Field name="account" widget="many2one" label="Account" :options="ACCOUNT" />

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

