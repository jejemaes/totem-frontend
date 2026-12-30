<script setup lang="ts">
/*
 * The payment method table -- and NOTHING that ties it to a route: the routed
 * page decides what opening a row means. The fetch, the sort, the filters and
 * the row's Delete are PAYMENT_METHOD_SOURCE's (paymentMethodSource.ts), the
 * filter bar its container's. See ContactTagListView for the contract in full.
 *
 * Reorderable by drag: the order is the one a payment's dropdown offers the
 * methods in, and `sequence` is a number nobody should have to type. A handful
 * of rows, so the whole list sits on one page (ListView's non-paged
 * `resequence`) and the drop renumbers it from 1.
 */
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import { computed, useTemplateRef } from 'vue'

import { can } from '@/auth/permissions'
import Field from '@/components/list/Field.vue'
import ListView from '@/components/list/ListView.vue'
import { useRecordFilters } from '@/composables/useRecordFilters'
import { formatIban } from '@/resources/bankIdentifiers'
import {
  PAYMENT_METHOD_TYPE_CHOICES,
  resequencePaymentMethods,
  type PaymentMethodFilters,
} from '@/resources/paymentMethods'

import { PAYMENT_METHOD_SOURCE } from './paymentMethodSource'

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
const canUpdate = computed(() => can('totem.paymentmethod.update'))

/**
 * The resequence route, handed to <ListView> only when a drop can be saved:
 * numbering the methods is updating them, server-side. Decided once --
 * ListView reads it at creation.
 */
const resequence = canUpdate.value ? resequencePaymentMethods : undefined

// The container's set: its bar writes it, this view reads it (its empty block).
const { filters } = useRecordFilters<PaymentMethodFilters>(
  PAYMENT_METHOD_SOURCE.filterFields,
  { syncUrl: props.syncUrl },
)

/*
 * Declared once, outside the template: an object literal naming a binding is
 * rebuilt on every render, and each new one is new props for its <Field> --
 * which re-registers, and re-renders the list (see AccountMovementListView).
 */
const TYPE_OPTIONS = { choices: [...PAYMENT_METHOD_TYPE_CHOICES] }

const list = useTemplateRef<{ reload(): Promise<void> }>('list')

defineExpose({ reload: (): Promise<void> => list.value?.reload() ?? Promise.resolve() })
</script>

<template>
  <ListView
    ref="list"
    :source="PAYMENT_METHOD_SOURCE"
    :filters="filters"
    :page-size="pageSize"
    :sync-url="syncUrl"
    :resequence="resequence"
    storage-key="payment-methods"
    @loaded="emit('loaded', $event)"
  >
    <template #empty>
      <div class="table-empty">
        <i class="pi pi-credit-card" />
        <p v-if="filters.search">No payment method matches “{{ filters.search }}”.</p>
        <p v-else>No payment method yet.</p>
      </div>
    </template>

    <Field name="code" label="Code" sortable :width="15">
      <template #default="{ value }">
        <span class="payment-method-cell__code">{{ value }}</span>
      </template>
    </Field>

    <Field name="name" label="Name" sortable />

    <Field
      name="type"
      widget="selection"
      label="Type"
      sortable
      :width="15"
      :options="TYPE_OPTIONS"
    />

    <!-- Printed by groups of four; empty on a cash method. -->
    <Field name="iban" label="IBAN" :width="25">
      <template #default="{ value }">
        <span class="payment-method-cell__code">{{ formatIban(value) }}</span>
      </template>
    </Field>

    <Field name="active" label="Active" :width="10">
      <template #default="{ value }">
        <Tag :value="value ? 'Active' : 'Archived'" :severity="value ? 'success' : 'secondary'" />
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

/* A code or an IBAN is an identifier, read character by character. */
.payment-method-cell__code {
  font-family: ui-monospace, monospace;
  font-size: 0.85rem;
}
</style>
