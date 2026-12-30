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
import Field from '@/components/list/Field.vue'
import type { ListRow } from '@/components/list/fields/types'
import ListView from '@/components/list/ListView.vue'
import { useRecordFilters } from '@/composables/useRecordFilters'
import {
  amountDirection,
  formatAmount,
  type AccountFilters,
  type AccountRow,
} from '@/resources/accounts'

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

/** A <Field> slot is handed a generic row: the helpers below want an account. */
function account(row: ListRow): AccountRow {
  return row as AccountRow
}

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
      <div class="table-empty">
        <i class="pi pi-book" />
        <p v-if="filters.search">No account matches “{{ filters.search }}”.</p>
        <p v-else>No account yet.</p>
      </div>
    </template>

    <!-- The backend's own default ordering: a chart of accounts reads by code. -->
    <Field name="code" label="Code" sortable :width="15">
      <template #default="{ value }">
        <span class="account-cell__code">{{ value }}</span>
      </template>
    </Field>

    <Field name="name" label="Name" sortable />

    <Field name="balance" label="Balance" sortable align="end" :width="15">
      <template #default="{ row }">
        <div class="amount" :class="`amount--${amountDirection(account(row).balance)}`">
          {{ formatAmount(account(row).balance) }}
        </div>
      </template>
    </Field>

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

/* A code is an identifier, read character by character. */
.account-cell__code {
  font-family: ui-monospace, monospace;
  font-size: 0.85rem;
}

/* Right-aligned with tabular digits: a money column is scanned by magnitude. */
.amount {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.amount--debit {
  color: var(--p-red-500);
}
</style>
