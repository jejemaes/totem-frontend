<script setup lang="ts">
/*
 * The payment table -- and NOTHING that ties it to a route. The fetch, the
 * sort and the filters are PAYMENT_SOURCE's (paymentSource.ts), the filter bar
 * its container's. See ContactTagListView for the contract in full.
 *
 * The pencil emits `open`; the trash deletes, on a draft or a cancelled
 * payment only -- the states the backend lets go of. A done one booked a
 * movement and is cancelled first, from its form.
 *
 * Every field the backend serialises has a column, most of them OFF by
 * default -- the cog ticks them, and a ticked column reloads the page with its
 * key in `?fields=`.
 */
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import { computed, useTemplateRef } from 'vue'

import { can } from '@/auth/permissions'
import { deleteAction, type RecordAction } from '@/components/actions/actions'
import { toNumberOrNull } from '@/components/form/fields/values'
import Field from '@/components/list/Field.vue'
import type { ListRow } from '@/components/list/fields/types'
import ListView from '@/components/list/ListView.vue'
import { useRecordFilters } from '@/composables/useRecordFilters'
import { displayContact } from '@/resources/contacts'
import { formatMonetary } from '@/resources/currencies'
import { displayExpense } from '@/resources/expenses'
import { displayPaymentMethod } from '@/resources/paymentMethods'
import {
  deletePayment,
  isPaymentDeletable,
  PAYMENT_DIRECTION_CHOICES,
  PAYMENT_STATE_CHOICES,
  PAYMENT_TARGET_TYPE_CHOICES,
  paymentStateSeverity,
  type PaymentFilters,
  type PaymentRow,
} from '@/resources/payments'

import { PAYMENT_SOURCE } from './paymentSource'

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
const canUpdate = computed(() => can('totem.payment.update'))

// The container's set: its bar writes it, this view reads it (its empty block).
const { filters, activeFilters } = useRecordFilters<PaymentFilters>(
  PAYMENT_SOURCE.filterFields,
  { syncUrl: props.syncUrl },
)

/** A <Field> slot is handed a generic row: the helpers below want a payment. */
function payment(row: ListRow): PaymentRow {
  return row as PaymentRow
}

/** The label of a state, the raw value when the backend grew one unknown here. */
function stateLabel(state: unknown): string {
  return PAYMENT_STATE_CHOICES.find((choice) => choice.value === state)?.label ?? String(state)
}

/*
 * Declared once, outside the template: an object literal naming a binding is
 * rebuilt on every render, and each new one is new props for its <Field> --
 * which re-registers, and re-renders the list (see AccountMovementListView).
 */
const CONTACT = { relationDisplay: displayContact }
const PAYMENT_METHOD = { relationDisplay: displayPaymentMethod }
const PAYMENT_DIRECTION_OPTIONS = { choices: [...PAYMENT_DIRECTION_CHOICES] }
const PAYMENT_TARGET_TYPE_OPTIONS = { choices: [...PAYMENT_TARGET_TYPE_CHOICES] }
const EXPENSE = { relationDisplay: displayExpense }

const list = useTemplateRef<{ reload(): Promise<void> }>('list')

/** The label a confirmation quotes: the reference, else the date. */
function paymentLabel(row: PaymentRow): string {
  return row.reference ? `Payment ${row.reference}` : `The payment of ${row.date}`
}

/**
 * Offered on a deletable state only; a refusal raced in by another tab lands
 * in ListView's banner, as the backend words it.
 */
const ACTIONS: RecordAction<PaymentRow>[] = [
  deleteAction<PaymentRow>({
    permission: 'totem.payment.delete',
    condition: (payment) => isPaymentDeletable(payment.state),
    header: 'Delete this payment?',
    message: (payment) => `“${paymentLabel(payment)}” will be deleted.`,
    remove: (payment) => deletePayment(payment.id),
  }),
]

/**
 * The amount, signed by `direction` for display only: the backend stores it
 * positive, and a column of unsigned amounts would hide which way the money
 * went once the Direction column is unticked.
 */
function signedAmount(row: PaymentRow): string {
  const amount = toNumberOrNull(row.amount)
  const signed = amount !== null && row.direction === 'outgoing' ? -amount : amount
  return formatMonetary(signed, row.currency_code) ?? '—'
}
</script>

<template>
  <ListView
    ref="list"
    :source="PAYMENT_SOURCE"
    :filters="filters"
    :page-size="pageSize"
    :sync-url="syncUrl"
    storage-key="payments"
    :extra-fields="['state', 'reference', 'date']"
    :actions="ACTIONS"
    @loaded="emit('loaded', $event)"
  >
    <template #empty>
      <div class="table-empty">
        <i class="pi pi-money-bill" />
        <p v-if="filters.search">No payment matches “{{ filters.search }}”.</p>
        <p v-else-if="activeFilters.length">No payment matches these filters.</p>
        <p v-else>No payment yet.</p>
      </div>
    </template>

    <!-- Newest first, the backend's own default. -->
    <Field name="date" widget="date" label="Date" sortable :width="10" />

    <Field name="reference" label="Reference" sortable />

    <Field
      name="contact"
      widget="many2one"
      label="Contact"
      :width="18"
      :options="CONTACT"
    />

    <Field
      name="payment_method"
      widget="many2one"
      label="Method"
      :width="14"
      :options="PAYMENT_METHOD"
    />

    <Field
      name="direction"
      widget="selection"
      label="Direction"
      :width="10"
      :default-display="false"
      :options="PAYMENT_DIRECTION_OPTIONS"
    />

    <!-- The direction and the currency are read with the amount, whatever
         columns are ticked. -->
    <Field
      name="amount"
      label="Amount"
      :fields="['amount', 'direction', 'currency_code']"
      sortable
      align="end"
      :width="14"
    >
      <template #default="{ row }">
        <div class="amount" :class="{ 'amount--outgoing': payment(row).direction === 'outgoing' }">
          {{ signedAmount(payment(row)) }}
        </div>
      </template>
    </Field>

    <Field name="currency_code" label="Currency" :width="8" :default-display="false" />

    <Field name="state" label="State" sortable :width="10">
      <template #default="{ value }">
        <Tag :value="stateLabel(value)" :severity="paymentStateSeverity(value)" />
      </template>
    </Field>

    <Field
      name="target_type"
      widget="selection"
      label="Settles"
      :width="10"
      :default-display="false"
      :options="PAYMENT_TARGET_TYPE_OPTIONS"
    />

    <!-- Labelled like the expense filter's chips: number and name. -->
    <Field
      name="expense"
      widget="many2one"
      label="Expense"
      :width="18"
      :options="EXPENSE"
    />

    <Field
      name="account_movement"
      widget="many2one"
      label="Movement"
      :width="16"
      :default-display="false"
    />

    <Field
      name="done_date"
      widget="datetime"
      label="Done on"
      sortable
      :width="14"
      :default-display="false"
    />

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

/* Right-aligned with tabular digits: a money column is scanned by magnitude. */
.amount {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.amount--outgoing {
  color: var(--p-red-500);
}
</style>
