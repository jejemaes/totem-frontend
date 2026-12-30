<script setup lang="ts">
/*
 * The expense table, with its filter bar -- and NOTHING that ties it to a
 * route: the routed page decides what opening a row means. See
 * ContactTagListView for the contract in full.
 *
 * Every serialised field but the file and the description has a column. Eight
 * are shown by default, declared first so they read in that order: number,
 * name, status, date, supplier, total, due amount, payment status. The others
 * are OFF -- the cog ticks them. A column order a user already saved wins over
 * the declaration order (see columns.ts).
 *
 * The fetch, the sort, the filters and the actions are EXPENSE_SOURCE's
 * (expenseSource.ts): one row's Delete, and Confirm / Reset to draft on the
 * selection -- the rows are `selectable`.
 */
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import { computed, useTemplateRef } from 'vue'

import { can } from '@/auth/permissions'
import MultiRecordFilters from '@/components/filters/MultiRecordFilters.vue'
import Field from '@/components/list/Field.vue'
import ListView from '@/components/list/ListView.vue'
import { useRecordFilters } from '@/composables/useRecordFilters'
import { displayAccount } from '@/resources/accounts'
import { displayContact } from '@/resources/contacts'
import {
  expensePaymentStatusLabel,
  expensePaymentStatusSeverity,
  expenseStatusLabel,
  expenseStatusSeverity,
  expenseTypeLabel,
  type ExpenseFilters,
} from '@/resources/expenses'

import { EXPENSE_SOURCE } from './expenseSource'

const props = withDefaults(
  defineProps<{
    /** Mirror page, sort and filters in the query string. ONLY the routed page sets it. */
    syncUrl?: boolean
    pageSize?: number
  }>(),
  { syncUrl: false, pageSize: 20 },
)

const emit = defineEmits<{
  /** The edit button of a row: what that means is up to the caller. */
  open: [id: string]
  /** Every settled response, so the caller can show the count in its header. */
  loaded: [total: number]
}>()

/** A computed, not a bare `can()` call: see ContactListView. */
const canUpdate = computed(() => can('totem.expense.update'))

// The container's set under one -- whose bar replaces this view's `#header`.
const { filters, setFilters, updateFilters, activeFilters } = useRecordFilters<ExpenseFilters>(
  EXPENSE_SOURCE.filterFields,
  // EXPLICIT: useFilter reads the URL by default.
  { syncUrl: props.syncUrl },
)

/** Each amount is written in its own row's currency. */
const MONETARY = { currencyField: 'currency_code' }

const list = useTemplateRef<{ reload(): Promise<void> }>('list')

defineExpose({ reload: (): Promise<void> => list.value?.reload() ?? Promise.resolve() })
</script>

<template>
  <ListView
    ref="list"
    :source="EXPENSE_SOURCE"
    :filters="filters"
    :page-size="pageSize"
    :sync-url="syncUrl"
    storage-key="expenses"
    selectable
    @loaded="emit('loaded', $event)"
  >
    <template #header="{ loading, reload }">
      <MultiRecordFilters
        :fields="EXPENSE_SOURCE.filterFields"
        :filters="filters"
        :active-filters="activeFilters"
        :loading="loading"
        search-placeholder="Search a number, a name or a reference…"
        @apply="setFilters"
        @patch="updateFilters"
        @refresh="reload"
      />
    </template>

    <template #empty>
      <div class="table-empty">
        <i class="pi pi-receipt" />
        <p v-if="filters.search">No expense matches “{{ filters.search }}”.</p>
        <p v-else-if="activeFilters.length">No expense matches these filters.</p>
        <p v-else>No expense yet.</p>
      </div>
    </template>

    <!-- The default columns first, in their reading order: number, name,
         status, date, supplier, total, due amount, payment status. Every other column
         follows, OFF by default -- the cog ticks them. -->
    <Field name="number" label="Number" sortable :width="14">
      <template #default="{ value }">
        <span class="expense-cell__number">{{ value }}</span>
      </template>
    </Field>

    <Field name="name" label="Name" />

    <Field name="status" label="Status" :width="10">
      <template #default="{ value }">
        <Tag
          v-if="value"
          :value="expenseStatusLabel(value)"
          :severity="expenseStatusSeverity(value)"
        />
      </template>
    </Field>

    <!-- Newest first: the source's default sort. -->
    <Field name="date" widget="date" label="Date" sortable :width="10" />

    <Field
      name="contact"
      widget="many2one"
      label="Supplier"
      :options="{ relationDisplay: displayContact }"
    />

    <!-- A monetary column asks for `currency_code` itself, ticked or not. -->
    <Field
      name="amount_total"
      widget="monetary"
      label="Total"
      sortable
      :width="12"
      :options="MONETARY"
    />

    <Field
      name="amount_residual"
      widget="monetary"
      label="Due amount"
      sortable
      :width="12"
      :options="MONETARY"
    />

    <Field name="payment_status" label="Payment status" :width="12">
      <template #default="{ value }">
        <Tag
          v-if="value"
          :value="expensePaymentStatusLabel(value)"
          :severity="expensePaymentStatusSeverity(value)"
        />
      </template>
    </Field>

    <Field name="type" label="Type" :width="10" :default-display="false">
      <template #default="{ value }">{{ expenseTypeLabel(value) }}</template>
    </Field>

    <Field name="reference" label="Reference" :width="12" :default-display="false" />

    <Field
      name="due_date"
      widget="date"
      label="Due date"
      sortable
      :width="10"
      :default-display="false"
    />

    <Field
      name="account"
      widget="many2one"
      label="Account"
      :width="16"
      :default-display="false"
      :options="{ relationDisplay: displayAccount }"
    />

    <Field
      name="category"
      widget="many2one"
      label="Category"
      :width="14"
      :default-display="false"
    />

    <Field
      name="amount_subtotal"
      widget="monetary"
      label="Subtotal"
      sortable
      :width="12"
      :default-display="false"
      :options="MONETARY"
    />

    <Field
      name="amount_tax"
      widget="monetary"
      label="Tax"
      sortable
      :width="12"
      :default-display="false"
      :options="MONETARY"
    />

    <Field
      name="amount_paid"
      widget="monetary"
      label="Paid"
      sortable
      :width="12"
      :default-display="false"
      :options="MONETARY"
    />

    <Field name="currency_code" label="Currency" :width="8" :default-display="false" />

    <Field
      name="create_date"
      widget="datetime"
      label="Created on"
      sortable
      :width="14"
      :default-display="false"
    />

    <Field
      name="update_date"
      widget="datetime"
      label="Updated on"
      :width="14"
      :default-display="false"
    />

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

/* A number is an identifier, read character by character. */
.expense-cell__number {
  font-family: ui-monospace, monospace;
  font-size: 0.85rem;
}
</style>
