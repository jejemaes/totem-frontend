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
 * The number is fetched even when its column is unticked (`extra-fields`):
 * the delete confirmation quotes it.
 *
 * The rows are `selectable`: Confirm and Reset to draft run on the selection,
 * the routes taking a filter already -- the picked ids, or on "Select all" the
 * list's filters as they stand, search and URL included. An unfiltered
 * "Select all" is refused by the backend: an empty filter would be every
 * expense, and it asks for at least one. Offered whatever the statuses picked --
 * a selection action has no `condition` -- and refused as a whole by the
 * backend when one expense cannot go: the 422 names it in ListView's banner.
 */
import Button from 'primevue/button'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import { computed, ref, useTemplateRef } from 'vue'

import { ApiError } from '@/api/client'
import { can } from '@/auth/permissions'
import type { SelectionEntry } from '@/components/actions/actions'
import type { FilterFields } from '@/components/filters/filters'
import MultiRecordFilters from '@/components/filters/MultiRecordFilters.vue'
import DeleteButton from '@/components/list/DeleteButton.vue'
import Field from '@/components/list/Field.vue'
import type { ListRow } from '@/components/list/fields/types'
import ListView from '@/components/list/ListView.vue'
import { useFilter } from '@/composables/useFilter'
import {
  accountCategoryDisplayNames,
  searchAccountCategories,
} from '@/resources/accountCategories'
import { accountDisplayNames, displayAccount, searchAccounts } from '@/resources/accounts'
import { contactDisplayNames, displayContact, searchContacts } from '@/resources/contacts'
import {
  deleteExpense,
  displayExpense,
  EXPENSE_PAYMENT_STATUS_CHOICES,
  EXPENSE_SORTABLE,
  EXPENSE_STATUS_CHOICES,
  EXPENSE_TYPE_CHOICES,
  expensePaymentStatusLabel,
  expensePaymentStatusSeverity,
  expenseStatusLabel,
  expenseStatusSeverity,
  expenseDisplayNames,
  expenseTypeLabel,
  listExpenses,
  searchExpenses,
  confirmExpenses,
  resetExpenses,
  type ExpenseFilters,
  type ExpenseRow,
} from '@/resources/expenses'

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

/** Computeds, not bare `can()` calls: see ContactListView. */
const canUpdate = computed(() => can('totem.expense.update'))
const canDelete = computed(() => can('totem.expense.delete'))

/**
 * The filters this screen offers, keyed by the query parameter the API takes.
 * `allowNull` on `category` alone: every other MultiValue of the backend is
 * declared `allow_null=False` -- an expense always has a supplier and an
 * account, while its category is optional.
 *
 * The category filter offers EVERY category, not `applicable_to` one account
 * as the form does: the list spans all the accounts.
 */
const FILTER_FIELDS: FilterFields = {
  search: {
    type: 'string',
    label: 'Search',
    help_text: 'Matches the number, the name or the supplier reference.',
  },
  // What an upload's toast links to (`?id=a,b`): the expenses it created.
  id: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Expenses',
    help_text: 'Keep these expenses only.',
    options: {
      fetch: searchExpenses,
      resolve: expenseDisplayNames,
      relationDisplay: displayExpense,
    },
  },
  contact: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Supplier',
    help_text: 'Keep the expenses of these suppliers.',
    options: {
      fetch: searchContacts,
      resolve: contactDisplayNames,
      relationDisplay: displayContact,
      permission: 'totem.contact.read',
    },
  },
  account: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Account',
    help_text: 'Keep the expenses booked on these accounts.',
    options: {
      fetch: searchAccounts,
      resolve: accountDisplayNames,
      relationDisplay: displayAccount,
      permission: 'totem.account.read',
    },
  },
  category: {
    type: 'many2one',
    widget: 'many2many_tags',
    label: 'Category',
    help_text: 'Keep the expenses filed under these categories.',
    allowNull: true,
    nullLabel: 'Uncategorized',
    options: {
      fetch: searchAccountCategories,
      resolve: accountCategoryDisplayNames,
      permission: 'totem.accountcategory.read',
    },
  },
  status: {
    type: 'selection',
    widget: 'many2many_tags',
    label: 'Status',
    help_text: 'Keep the expenses in these statuses.',
    options: { choices: [...EXPENSE_STATUS_CHOICES] },
  },
  type: {
    type: 'selection',
    widget: 'many2many_tags',
    label: 'Type',
    help_text: 'Keep the expenses of these types.',
    options: { choices: [...EXPENSE_TYPE_CHOICES] },
  },
  payment_status: {
    type: 'selection',
    widget: 'many2many_tags',
    label: 'Payment status',
    help_text: 'Keep the expenses in these payment statuses.',
    options: { choices: [...EXPENSE_PAYMENT_STATUS_CHOICES] },
  },
  // Calendar days, both INCLUSIVE: the backend compares with gte / lte on a
  // DateField, so "to 16/10" keeps the 16th.
  date_from: {
    type: 'date',
    label: 'From',
    help_text: 'Expenses dated on or after this day.',
  },
  date_to: {
    type: 'date',
    label: 'To',
    help_text: 'Expenses dated on or before this day.',
  },
}

const { filters, setFilters, updateFilters, activeFilters } = useFilter<ExpenseFilters>(
  FILTER_FIELDS,
  // EXPLICIT: useFilter reads the URL by default.
  { syncUrl: props.syncUrl },
)

/** A <Field> slot is handed a generic row: remove() wants an expense. */
function expense(row: ListRow): ExpenseRow {
  return row as ExpenseRow
}

/** Each amount is written in its own row's currency. */
const MONETARY = { currencyField: 'currency_code' }

/** Both reload: the statuses (and the due amounts) of the page change. */
const SELECTION_ACTIONS: SelectionEntry<ExpenseFilters>[] = [
  {
    key: 'confirm',
    label: 'Confirm',
    icon: 'pi pi-check',
    permission: 'totem.expense.update',
    reload: true,
    run: (filter) => confirmExpenses(filter),
  },
  {
    key: 'reset',
    label: 'Reset to draft',
    icon: 'pi pi-undo',
    permission: 'totem.expense.update',
    confirm: {
      header: 'Reset these expenses to draft?',
      message: 'Their movements are deleted. Refused while one still has payments.',
    },
    reload: true,
    run: (filter) => resetExpenses(filter),
  },
]

const list = useTemplateRef<{ reload(): Promise<void> }>('list')

const deleteError = ref<string | null>(null)

/**
 * An expense with payments or movements cannot be removed: `PROTECT` foreign
 * keys. The refusal is shown as-is -- the backend names the reason better.
 */
async function remove(row: ExpenseRow): Promise<void> {
  deleteError.value = null
  try {
    await deleteExpense(row.id)
    void list.value?.reload()
  } catch (caught) {
    deleteError.value =
      caught instanceof ApiError ? caught.message : 'This expense could not be deleted.'
  }
}

defineExpose({ reload: (): Promise<void> => list.value?.reload() ?? Promise.resolve() })
</script>

<template>
  <Message v-if="deleteError" severity="error" :closable="false" class="page__message">
    {{ deleteError }}
  </Message>

  <ListView
    ref="list"
    :fetch-page="listExpenses"
    :filters="filters"
    sort-field="date"
    :sort-order="-1"
    :sortable="EXPENSE_SORTABLE"
    :page-size="pageSize"
    :sync-url="syncUrl"
    storage-key="expenses"
    :extra-fields="['number']"
    selectable
    :selection-actions="SELECTION_ACTIONS"
    @loaded="emit('loaded', $event)"
  >
    <template #header="{ loading, reload }">
      <MultiRecordFilters
        :fields="FILTER_FIELDS"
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

    <!-- Newest first, the backend's own default. -->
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
      <DeleteButton
        v-if="canDelete"
        label="Delete this expense?"
        :message="`“${row.number}” will be deleted, with its file.`"
        @confirm="remove(expense(row))"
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
