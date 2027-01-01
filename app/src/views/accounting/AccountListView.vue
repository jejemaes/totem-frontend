<script setup lang="ts">
/*
 * The account table -- and NOTHING that ties it to a route: the routed page
 * decides what opening a row, or its movements, means. The fetch, the sort,
 * the filters and the row's Delete are ACCOUNT_SOURCE's (accountSource.ts),
 * the filter bar its container's. See ContactTagListView for the contract in
 * full.
 *
 * Unlike the other lists, a row has a THIRD way out: its movements. That is
 * an event of its own rather than a variant of `open`, so a caller embedding
 * this table can offer one without the other.
 */
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import { computed, useTemplateRef } from 'vue'

import { can } from '@/auth/permissions'
import EmptyState from '@/components/EmptyState.vue'
import Field from '@/components/list/Field.vue'
import ListView from '@/components/list/ListView.vue'
import { useRecordFilters } from '@/composables/useRecordFilters'
import type { AccountFilters } from '@/resources/accounts'
import { displayProject } from '@/resources/projects'

import { ACCOUNT_SOURCE } from './accountSource'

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
  /** The movements button of a row. */
  movements: [id: string]
  /** Every settled response, so the caller can show the count in its header. */
  loaded: [total: number]
}>()

/** Computeds, not bare `can()` calls: see ContactListView. */
const canUpdate = computed(() => can('totem.account.update'))
const canReadMovements = computed(() => can('totem.accountmovement.read'))

// The container's set: its bar writes it, this view reads it (its empty block).
const { filters } = useRecordFilters<AccountFilters>(
  ACCOUNT_SOURCE.filterFields,
  { syncUrl: props.syncUrl },
)

/** Declared once, outside the template: see AccountMovementListView. */
const PROJECT = { relationDisplay: displayProject }

const list = useTemplateRef<{ reload(): Promise<void> }>('list')

defineExpose({ reload: (): Promise<void> => list.value?.reload() ?? Promise.resolve() })
</script>

<template>
  <ListView
    ref="list"
    :source="ACCOUNT_SOURCE"
    :filters="filters"
    :page-size="pageSize"
    :sync-url="syncUrl"
    storage-key="accounts"
    @loaded="emit('loaded', $event)"
  >
    <template #empty>
      <EmptyState icon="pi pi-book" noun="account" :search="filters.search" />
    </template>

    <!-- The backend's own default ordering: a chart of accounts reads by code. -->
    <Field name="code" label="Code" sortable :width="15" :options="{ styling: 'code' }" />

    <Field name="name" label="Name" sortable />

    <!-- Not sortable: the backend does not take `project` in `?ordering=`. -->
    <Field name="project" widget="many2one" label="Project" :width="20" :options="PROJECT" />

    <Field
      name="balance"
      widget="monetary"
      label="Balance"
      sortable
      :width="15"
      :options="{ colorSign: true }"
    />

    <Field name="active" label="Active" sortable :width="10">
      <template #default="{ value }">
        <Tag :value="value ? 'Active' : 'Archived'" :severity="value ? 'success' : 'secondary'" />
      </template>
    </Field>

    <template #actions="{ row }">
      <Button
        v-if="canReadMovements"
        icon="pi pi-list"
        text
        rounded
        severity="secondary"
        aria-label="Movements"
        title="Movements"
        @click="emit('movements', row.id)"
      />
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

