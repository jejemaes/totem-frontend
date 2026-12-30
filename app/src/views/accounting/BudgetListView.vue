<script setup lang="ts">
/*
 * The budget table -- and NOTHING that ties it to a route. The fetch, the
 * sort, the filters and the row's Delete are BUDGET_SOURCE's (budgetSource.ts),
 * the filter bar its container's. See ContactTagListView for the contract in
 * full.
 */
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import { computed, useTemplateRef } from 'vue'

import { can } from '@/auth/permissions'
import EmptyState from '@/components/EmptyState.vue'
import Field from '@/components/list/Field.vue'
import ListView from '@/components/list/ListView.vue'
import { useRecordFilters } from '@/composables/useRecordFilters'
import { displayAccount } from '@/resources/accounts'
import type { BudgetFilters } from '@/resources/budgets'
import { displayUser } from '@/resources/users'

import { BUDGET_SOURCE } from './budgetSource'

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
  /** The chart button of a row: its positions, charted. Up to the caller too. */
  chart: [id: string]
  /** Every settled response, so the caller can show the count in its header. */
  loaded: [total: number]
}>()

/** A computed, not a bare `can()` call: see ContactListView. */
const canUpdate = computed(() => can('totem.budget.update'))

// The container's set: its bar writes it, this view reads it (its empty block).
const { filters, activeFilters } = useRecordFilters<BudgetFilters>(
  BUDGET_SOURCE.filterFields,
  { syncUrl: props.syncUrl, searchKey: BUDGET_SOURCE.searchKey },
)

/*
 * Declared once, outside the template: an object literal naming a binding is
 * rebuilt on every render, and each new one is new props for its <Field> --
 * which re-registers, and re-renders the list (see AccountMovementListView).
 */
const ACCOUNT = { relationDisplay: displayAccount }
const USER = { relationDisplay: displayUser }

const list = useTemplateRef<{ reload(): Promise<void> }>('list')

defineExpose({ reload: (): Promise<void> => list.value?.reload() ?? Promise.resolve() })
</script>

<template>
  <ListView
    ref="list"
    :source="BUDGET_SOURCE"
    :filters="filters"
    :page-size="pageSize"
    :sync-url="syncUrl"
    storage-key="budgets"
    @loaded="emit('loaded', $event)"
  >
    <template #empty>
      <EmptyState
        icon="pi pi-chart-pie"
        noun="budget"
        :search="filters.name"
        :filtered="activeFilters.length > 0"
      />
    </template>

    <Field name="name" label="Name" sortable />

    <Field name="account" widget="many2one" label="Account"
           :options="ACCOUNT" />

    <Field name="user" widget="many2one" label="User" :options="USER"
           :width="12" />

    <Field name="total_planned_amount" widget="monetary" label="Planned" sortable :width="12" />

    <Field name="total_practical_amount" widget="monetary" label="Actual" sortable :width="12" />

    <!-- Virtual on the backend, so never sortable: `?ordering=` would be a 422. -->
    <Field name="uncategorized_movement_count" widget="integer" label="Uncategorized Movements"
           :width="10" />

    <Field name="active" label="Active" sortable :width="10">
      <template #default="{ value }">
        <Tag :value="value ? 'Active' : 'Archived'" :severity="value ? 'success' : 'secondary'" />
      </template>
    </Field>

    <template #actions="{ row }">
      <!-- No permission check: reading the budget is what shows this list. -->
      <Button
        icon="pi pi-chart-bar"
        text
        rounded
        severity="secondary"
        aria-label="Chart"
        @click="emit('chart', row.id)"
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

