<script setup lang="ts">
/*
 * The movements of ONE account, with their filter bar -- and nothing that ties
 * them to a route. See ContactTagListView for the contract in full.
 *
 * The account is a PROP, and the DOMAIN of the view's source
 * (accountMovementSource.ts): sent with every request over the filter set,
 * and never offered as a filter -- the user must not clear it, which would
 * turn "this account's movements" into everyone's. The filter bar is the
 * container's, built from the same source.
 */
import Button from 'primevue/button'
import { computed, useTemplateRef } from 'vue'

import { can } from '@/auth/permissions'
import { deleteAction, type RecordAction } from '@/components/actions/actions'
import Field from '@/components/list/Field.vue'
import type { ListRow } from '@/components/list/fields/types'
import ListView from '@/components/list/ListView.vue'
import { useRecordFilters } from '@/composables/useRecordFilters'
import {
  deleteAccountMovement,
  MOVEMENT_ORIGIN_BADGES,
  MOVEMENT_ORIGIN_CHOICES,
  type AccountMovementFilters,
  type AccountMovementRow,
} from '@/resources/accountMovements'
import { amountDirection, formatAmount } from '@/resources/accounts'
import { displayContact } from '@/resources/contacts'

import { accountMovementSource } from './accountMovementSource'

const props = withDefaults(
  defineProps<{
    /** The account whose movements are listed. Fixed for the life of the view. */
    accountId: string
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
  /** A row was deleted: whatever the caller shows about the account (its balance) is stale. */
  deleted: [id: string]
}>()

/** A computed, not a bare `can()` call: see ContactListView. */
const canUpdate = computed(() => can('totem.accountmovement.update'))

/** Shared with the chart, read once: a caller showing another account remounts this view. */
const SOURCE = accountMovementSource(props.accountId)

/*
 * Declared once, outside the template: an object literal naming a binding is
 * rebuilt on every render, and each new one is new props for its <Field> --
 * which re-registers, and re-renders the list. Bounded in a normal render; a
 * loop ("Maximum recursive updates") under a hot reload of ListView, which
 * forces every child to update.
 */
const CONTACT = { relationDisplay: displayContact }
const ORIGIN = { choices: [...MOVEMENT_ORIGIN_CHOICES], badges: MOVEMENT_ORIGIN_BADGES }

// The container's set: its bar writes it, this view reads it (its empty block).
const { filters, activeFilters } = useRecordFilters<AccountMovementFilters>(SOURCE.filterFields, {
  syncUrl: props.syncUrl,
})

/** A <Field> slot is handed a generic row: the helpers below want a movement. */
function movement(row: ListRow): AccountMovementRow {
  return row as AccountMovementRow
}

const list = useTemplateRef<{ reload(): Promise<void> }>('list')

/**
 * Not on a movement booked by a document (`origin_type`): that one is the
 * document's, and the backend refuses it -- correct the payment instead.
 * `origin_type` is an extra field, so the cog cannot drop it.
 */
const ACTIONS: RecordAction<AccountMovementRow>[] = [
  deleteAction<AccountMovementRow>({
    permission: 'totem.accountmovement.delete',
    condition: (movement) => !movement.origin_type,
    header: 'Delete this movement?',
    message: (movement) => `“${movement.name}” will be removed, and the account balance with it.`,
    remove: async (movement) => {
      await deleteAccountMovement(movement.id)
      emit('deleted', movement.id)
    },
  }),
]

defineExpose({ reload: (): Promise<void> => list.value?.reload() ?? Promise.resolve() })
</script>

<template>
  <ListView
    ref="list"
    :source="SOURCE"
    :filters="filters"
    :page-size="pageSize"
    :sync-url="syncUrl"
    storage-key="account-movements"
    :extra-fields="['name', 'origin_type']"
    :actions="ACTIONS"
    @loaded="emit('loaded', $event)"
  >
    <template #empty>
      <div class="table-empty">
        <i class="pi pi-list" />
        <p v-if="filters.search">No movement matches “{{ filters.search }}”.</p>
        <p v-else-if="activeFilters.length">No movement matches these filters.</p>
        <p v-else>No movement on this account yet.</p>
      </div>
    </template>

    <!-- Newest first, the backend's own default: a ledger is read from the top. -->
    <Field name="date" widget="date" label="Date" sortable :width="12" />

    <Field name="name" label="Name" sortable />

    <Field name="category" widget="many2one" label="Category" :width="18" />

    <Field
      name="contact"
      widget="many2one"
      label="Contact"
      :width="18"
      :options="CONTACT"
    />

    <Field name="amount" label="Amount" sortable align="end" :width="14">
      <template #default="{ row }">
        <div class="amount" :class="`amount--${amountDirection(movement(row).amount)}`">
          {{ formatAmount(movement(row).amount) }}
        </div>
      </template>
    </Field>

    <!-- Empty for a movement entered by hand: only a booked one has a badge. -->
    <Field
      name="origin_type"
      widget="selection_badge"
      label="Origin"
      :width="10"
      :options="ORIGIN"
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

.amount--debit {
  color: var(--p-red-500);
}

.amount--credit {
  color: var(--p-primary-color);
}
</style>
