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
import Field from '@/components/list/Field.vue'
import type { ListRow } from '@/components/list/fields/types'
import ListView from '@/components/list/ListView.vue'
import { useRecordFilters } from '@/composables/useRecordFilters'
import { displayAccount, formatAmount } from '@/resources/accounts'
import type { BudgetFilters, BudgetRow } from '@/resources/budgets'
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

/** A <Field> slot is handed a generic row: the helpers below want a budget. */
function budget(row: ListRow): BudgetRow {
  return row as BudgetRow
}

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
      <div class="table-empty">
        <i class="pi pi-chart-pie" />
        <p v-if="filters.name">No budget matches “{{ filters.name }}”.</p>
        <p v-else-if="activeFilters.length">No budget matches these filters.</p>
        <p v-else>No budget yet.</p>
      </div>
    </template>

    <Field name="name" label="Name" sortable />

    <Field name="account" widget="many2one" label="Account"
           :options="ACCOUNT" />

    <Field name="user" widget="many2one" label="User" :options="USER"
           :width="12" />

    <Field name="total_planned_amount" label="Planned" sortable align="end" :width="12">
      <template #default="{ row }">
        <div class="amount">{{ formatAmount(budget(row).total_planned_amount) }}</div>
      </template>
    </Field>

    <Field name="total_practical_amount" label="Actual" sortable align="end" :width="12">
      <template #default="{ row }">
        <div class="amount">{{ formatAmount(budget(row).total_practical_amount) }}</div>
      </template>
    </Field>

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

/* Right-aligned with tabular digits: a money column is scanned by magnitude. */
.amount {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
