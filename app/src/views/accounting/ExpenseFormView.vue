<script setup lang="ts">
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import Tag from 'primevue/tag'
import { computed, ref, watch } from 'vue'

import type { RecordAction } from '@/components/actions/actions'
import type { FormData } from '@/components/form/context'
import Field from '@/components/form/fields/Field.vue'
import type { RelationFetch } from '@/components/form/fields/many2one'
import type { FieldValue } from '@/components/form/fields/types'
import { toNumberOrNull } from '@/components/form/fields/values'
import FieldGroup from '@/components/form/FieldGroup.vue'
import FormColumns from '@/components/form/FormColumns.vue'
import FormView from '@/components/form/FormView.vue'
import FileInputWidget from '@/components/form/widget/FileInputWidget.vue'
import { badgeSeverity } from '@/components/list/fields/cells'
import { useResourceForm } from '@/composables/useResourceForm'
import {
  searchApplicableCategories,
  type AccountCategoryRef,
} from '@/resources/accountCategories'
import { displayAccount, searchAccounts, type AccountRef } from '@/resources/accounts'
import { displayContact, searchContacts, type ContactRef } from '@/resources/contacts'
import type { CurrencyCode } from '@/resources/currencies'
import {
  confirmExpenses,
  createExpense,
  deleteExpense,
  fetchExpense,
  fetchExpenseDefaults,
  EXPENSE_FILE_ACCEPT,
  EXPENSE_MAX_UPLOAD_BYTES,
  EXPENSE_TYPE_CHOICES,
  EXPENSE_PAYMENT_STATUS_BADGES,
  EXPENSE_STATUS_BADGES,
  expensePaymentStatusLabel,
  expenseStatusLabel,
  resetExpenses,
  updateExpense,
  type ExpenseCreatePayload,
  type ExpenseDetail,
  type ExpenseType,
  type ExpenseUpdatePayload,
} from '@/resources/expenses'

import ExpensePaymentListView from './ExpensePaymentListView.vue'

/*
 * The expense form, for both creating and editing, and with NO router: the
 * record comes in as the `id` prop and every way out is an event.
 *
 * The FILE is not a field: a `File` is not a FieldValue, so it lives in the
 * detached FileInputWidget, and this view owns what <Form> would have done for
 * it -- exactly as DocumentFormView does: the value (`file`), its reset on
 * every record change (`onLoaded`), its dirtiness (`hasExternalChanges`) and
 * the backend's errors on `file_content` (`fileError`). Picked on a create
 * only: the update schema has no file. Optional, unlike a document's.
 *
 * The number, the total, the paid amounts and both statuses are the
 * backend's: shown read-only on an existing expense, named by no payload
 * builder. The total is the subtotal plus the tax, which are what is written.
 *
 * Nothing is `required`: a DRAFT may be incomplete, and the Confirm action is
 * where the backend asks for a name, a date, a supplier, an account and a
 * subtotal -- its refusal names the missing ones in the actions' banner.
 * Confirm (on a draft) and Reset (on a done expense) are record actions: the
 * endpoint answers 204, so `run` reads the expense again and hands it back,
 * and the form re-seeds from it without a skeleton.
 *
 * Outside draft, the fields its movement copies are LOCKED by the backend
 * (`ExpenseService.LOCKED_FIELDS`): `locked` makes them readonly here, read
 * from the STORED status -- the draft holds none, and a reset re-seeds the
 * record, which unlocks them. The type, the reference, the due date and the
 * description stay editable.
 *
 * The CATEGORY is narrowed to the account PICKED IN THE DRAFT, through
 * `applicable_to` -- general, or that account's own: the backend refuses
 * another account's. The account is the draft's, not the record's, so the list
 * follows a change of account before any save; the <Field> is keyed on it, and
 * remounts with an empty candidate list -- ManyToOneField loads once per mount,
 * and would otherwise keep offering the previous account's categories. A
 * category left over from the previous account is not cleared here: the draft
 * is <Form>'s, and the backend names the conflict on `category`.
 *
 * The CURRENCY has no <Field>: it is not for the user to pick here. It still
 * rides in the draft -- <Form> copies the whole of `data`, declared or not --
 * which is what the monetary fields read their symbol from
 * (`currencyField`), and what a create sends: the backend's default from
 * `default-values/`, else EUR. Never in `changed`, so never in a PATCH.
 *
 * Three tabs close the form: the PAYMENTS of an existing expense
 * (ExpensePaymentListView, absent on a create -- nothing to pay yet), the
 * description, and the stored FILE, drawn by the `file_viewer` widget from
 * `file_content` and `file_mimetype` -- in the draft for it, sent by no
 * payload builder. Its PDF viewer waits for a width before fetching, so the
 * hidden panel downloads nothing. NOT lazy, as on DocumentFormView: a lazy
 * TabPanel would unmount the description's <Field>, which would drop out of
 * `values` while the payments show. A payment written there moves the paid amounts and the
 * status: the expense is fetched again and swapped in through `form.replace`
 * -- no skeleton -- which the list allows only on a clean form.
 */
const props = defineProps<{
  /** `null` creates. A prop rather than the route param, so a modal can drive it. */
  id: string | null
}>()

const emit = defineEmits<{
  saved: [expense: ExpenseDetail, mode: 'create' | 'edit']
  /** Cancel, or "Back" after a failed load: the caller decides where that goes. */
  cancel: []
  /** The record is gone: the caller decides where that leaves the user. */
  deleted: []
  /** The heading for whoever frames this form -- a page's <h1>, a Dialog's header. */
  title: [title: string]
}>()

/** `FieldValue` is wider than the payload accepts; `''` is no value. */
function text(value: FieldValue): string | null {
  return typeof value === 'string' && value !== '' ? value : null
}

function currency(value: FieldValue): CurrencyCode | null {
  return text(value) as CurrencyCode | null
}

function expenseType(value: FieldValue): ExpenseType | null {
  return text(value) as ExpenseType | null
}

/** The tax is never null on the backend: an emptied field means none. */
function tax(value: FieldValue): number {
  return toNumberOrNull(value) ?? 0
}

/**
 * The record as loaded, for what the draft does not carry: the payment
 * status, and whether a file was stored. Null on a create.
 */
const record = ref<ExpenseDetail | null>(null)

/** The nested relations, labelling the many2ones: see ContactFormView. */
const contact = ref<ContactRef | null>(null)
const account = ref<AccountRef | null>(null)
const category = ref<AccountCategoryRef | null>(null)

/**
 * The category loader of one account, built once per account: see the header.
 * Null without an account -- the field is then readonly, since every category
 * offered could turn out to belong to the account picked next.
 */
const CATEGORY_HELP =
  'Files the movements its payments book. The general categories, and the account’s own.'

const categoryLoaders = new Map<string, RelationFetch>()
function categoriesOf(accountId: FieldValue): RelationFetch | undefined {
  if (typeof accountId !== 'string' || accountId === '') return undefined
  let loader = categoryLoaders.get(accountId)
  if (!loader) {
    loader = searchApplicableCategories(accountId)
    categoryLoaders.set(accountId, loader)
  }
  return loader
}

/** The file to upload, owned here: see the header. */
const file = ref<File | null>(null)

/** Built key by key, never by copying the draft. */
function createPayload(values: FormData): ExpenseCreatePayload {
  return {
    type: expenseType(values.type),
    contact: text(values.contact),
    account: text(values.account),
    category: text(values.category),
    date: text(values.date),
    amount_subtotal: toNumberOrNull(values.amount_subtotal),
    amount_tax: tax(values.amount_tax),
    name: text(values.name),
    reference: text(values.reference),
    due_date: text(values.due_date),
    description: text(values.description),
    currency_code: currency(values.currency_code),
  }
}

/** Only the keys <Form> reports as edited reach the PATCH. */
function updatePayload(changed: FormData): ExpenseUpdatePayload {
  const body: ExpenseUpdatePayload = {}
  if ('type' in changed) body.type = expenseType(changed.type)
  if ('contact' in changed) body.contact = text(changed.contact)
  if ('account' in changed) body.account = text(changed.account)
  if ('category' in changed) body.category = text(changed.category)
  if ('date' in changed) body.date = text(changed.date)
  if ('amount_subtotal' in changed) body.amount_subtotal = toNumberOrNull(changed.amount_subtotal)
  if ('amount_tax' in changed) body.amount_tax = tax(changed.amount_tax)
  if ('name' in changed) body.name = text(changed.name)
  if ('reference' in changed) body.reference = text(changed.reference)
  if ('due_date' in changed) body.due_date = text(changed.due_date)
  if ('description' in changed) body.description = text(changed.description)
  return body
}

const form = useResourceForm<ExpenseDetail>({
  // A getter: the routed page reuses this component when only the param
  // changes, and the prop follows it.
  id: () => props.id,
  // The read-only keys too: they are <Field readonly>s, never edited, so
  // never in `changed`. `currency_code` falls back to the model's default
  // when the default-values request fails.
  defaults: {
    number: null,
    type: 'invoice',
    name: null,
    reference: null,
    date: null,
    due_date: null,
    contact: null,
    account: null,
    category: null,
    amount_subtotal: null,
    amount_tax: 0,
    amount_total: null,
    currency_code: 'EUR',
    description: null,
    amount_paid: null,
    amount_residual: null,
    file_content: null,
    file_mimetype: null,
  },
  // The amounts arrive as decimal strings; FloatField binds a number.
  toForm: (expense) => ({
    number: expense.number,
    type: expense.type,
    name: expense.name,
    reference: expense.reference,
    date: expense.date,
    due_date: expense.due_date,
    contact: expense.contact?.id ?? null,
    account: expense.account?.id ?? null,
    category: expense.category?.id ?? null,
    amount_subtotal: toNumberOrNull(expense.amount_subtotal),
    amount_tax: toNumberOrNull(expense.amount_tax),
    amount_total: toNumberOrNull(expense.amount_total),
    currency_code: expense.currency_code,
    description: expense.description,
    amount_paid: toNumberOrNull(expense.amount_paid),
    amount_residual: toNumberOrNull(expense.amount_residual),
    // Shown by the File tab's viewer; named by no payload builder.
    file_content: expense.file_content,
    file_mimetype: expense.file_mimetype,
  }),
  fetchOne: fetchExpense,
  fetchDefaults: fetchExpenseDefaults,
  onLoaded: (loaded) => {
    // A create gets its defaults here, a PARTIAL record: no `id`.
    record.value = loaded && 'id' in loaded && loaded.id ? (loaded as ExpenseDetail) : null
    contact.value = loaded?.contact ?? null
    account.value = loaded?.account ?? null
    category.value = loaded?.category ?? null
    file.value = null
  },
  hasExternalChanges: () => file.value !== null,
  create: (values) => createExpense(createPayload(values), file.value),
  update: (id, changed) => updateExpense(id, updatePayload(changed)),
  notFoundMessage: 'This expense no longer exists.',
  onSaved: (expense, mode) => emit('saved', expense, mode),
  // Refused while the expense has payments or movements (`PROTECT`). The
  // refusal is shown as-is: the backend names the reason better.
  remove: (id) => deleteExpense(id),
  onDeleted: () => emit('deleted'),
  deleteErrorMessage: 'This expense could not be deleted.',
})

const { isNew, data, saving } = form

/** The payments on an expense that has some to show, the description otherwise. */
const tab = ref(props.id ? 'payments' : 'description')
watch(isNew, (creating) => {
  tab.value = creating ? 'description' : 'payments'
})

/**
 * A payment was written: the paid amounts and the status are the backend's,
 * so the expense is read again. Its failure leaves the old totals on screen;
 * the next load corrects them.
 */
async function refreshTotals(): Promise<void> {
  if (!props.id) return
  try {
    form.replace(await fetchExpense(props.id))
  } catch {
    // Stale totals beat a load error over a form that is otherwise fine.
  }
}

/**
 * The File tab, on an expense stored WITH a file -- the record's, not the
 * draft's, though both agree: the key is never edited.
 */
const hasFile = computed(() => !isNew.value && Boolean(record.value?.file_content))

/** A mutable copy: the selection widget's `choices` is not a readonly array. */
const TYPE_CHOICES = [...EXPENSE_TYPE_CHOICES]

/** The fields a done or cancelled expense refuses to change: see the header. */
const locked = computed(() => record.value !== null && record.value.status !== 'draft')

/**
 * The status changes. Each answers 204: the expense is read again, and the
 * record `run` resolves is what the form re-seeds from.
 */
const ACTIONS: RecordAction<ExpenseDetail>[] = [
  {
    key: 'confirm',
    label: 'Confirm',
    icon: 'pi pi-check',
    severity: 'success',
    permission: 'totem.expense.update',
    condition: (expense) => expense.status === 'draft',
    run: async ([expense]) => {
      await confirmExpenses({ id: [expense.id] })
      return fetchExpense(expense.id)
    },
  },
  {
    key: 'reset',
    label: 'Reset to draft',
    icon: 'pi pi-undo',
    severity: 'secondary',
    permission: 'totem.expense.update',
    condition: (expense) => expense.status === 'done',
    confirm: {
      header: 'Reset to draft?',
      message: 'Its movement is deleted. Refused while it still has payments.',
    },
    run: async ([expense]) => {
      await resetExpenses({ id: [expense.id] })
      return fetchExpense(expense.id)
    },
  },
]

/** The backend's refusal of the file, or the widget's own. */
const fileError = computed(() => form.fieldErrors.value.file_content)

const title = computed(() => {
  if (isNew.value) return 'New expense'
  const number = text(data.value?.number ?? null)
  const name = text(data.value?.name ?? null)
  if (number && name) return `${number} · ${name}`
  return number ?? name ?? 'Expense'
})
</script>

<template>
  <FormView
    :form="form"
    :title="title"
    :skeleton="6"
    :actions="ACTIONS"
    delete-permission="totem.expense.delete"
    delete-header="Delete this expense?"
    :delete-message="`“${title}” will be deleted, with its file.`"
    @cancel="emit('cancel')"
    @title="emit('title', $event)"
  >
    <template #default="{ draft, dirty }">
      <!-- The kind of expense on the left, where it stands on the right. The
           type has no label: its buttons name themselves, and a label would
           push it under the badges' line. -->
      <div class="expense-form__head">
        <Field name="type" widget="selection_toggle" :options="{ choices: TYPE_CHOICES }" />

        <div v-if="record" class="expense-form__status">
          <Tag
            :value="expenseStatusLabel(record.status)"
            :severity="badgeSeverity(record.status, EXPENSE_STATUS_BADGES)"
          />
          <Tag
            v-if="record.payment_status"
            :value="expensePaymentStatusLabel(record.payment_status)"
            :severity="badgeSeverity(record.payment_status, EXPENSE_PAYMENT_STATUS_BADGES)"
          />
        </div>
      </div>

      <Field
        name="name"
        widget="string"
        label="Name"
        :readonly="locked"
        :options="{ maxLength: 255, placeholder: 'Office rent, October' }"
        help="Your own label for the expense. Required to confirm."
      />

      <FormColumns>
        <FieldGroup>
          <Field
            name="contact"
            widget="many2one"
            label="Supplier"
            :readonly="locked"
            help="The supplier who issued the invoice or receipt. Required to confirm."
            :options="{
              fetch: searchContacts,
              record: contact,
              relationDisplay: displayContact,
              permission: 'totem.contact.read',
            }"
          />

          <Field
            name="reference"
            widget="string"
            label="Supplier reference"
            :options="{ maxLength: 100 }"
            help="The number of the supplier's own invoice or receipt."
          />

          <Field
            name="account"
            widget="many2one"
            label="Account"
            :readonly="locked"
            help="The account its payments are booked on. Required to confirm."
            :options="{
              fetch: searchAccounts,
              record: account,
              relationDisplay: displayAccount,
              permission: 'totem.account.read',
            }"
          />

          <Field
            :key="String(draft.account ?? '')"
            name="category"
            widget="many2one"
            label="Category"
            :readonly="locked || !draft.account"
            :help="draft.account ? CATEGORY_HELP : 'Pick the account first.'"
            :options="{
              fetch: categoriesOf(draft.account),
              record: category,
              permission: 'totem.accountcategory.read',
            }"
          />
        </FieldGroup>

        <FieldGroup>
          <!-- Assigned by the backend at creation, from the year of the date. -->
          <Field v-if="!isNew" name="number" widget="string" label="Number" readonly />

          <Field
            name="date"
            widget="date"
            label="Date"
            :readonly="locked"
            help="The date on the invoice or receipt. Never in the future. Required to confirm."
          />

          <Field name="due_date" widget="date" label="Due date" />
        </FieldGroup>

        <FieldGroup>
          <!-- Written in the record's currency, drawn as its symbol. -->
          <Field
            name="amount_subtotal"
            widget="monetary"
            label="Subtotal"
            :readonly="locked"
            :options="{ currencyField: 'currency_code' }"
            help="Before tip and tax. Required to confirm."
          />
          <Field
            name="amount_tax"
            widget="monetary"
            label="Tax"
            :readonly="locked"
            :options="{ currencyField: 'currency_code' }"
          />
          <!-- Derived by the backend: shown, never sent. -->
          <Field
            v-if="!isNew"
            name="amount_total"
            widget="monetary"
            label="Total amount"
            readonly
            :options="{ currencyField: 'currency_code' }"
            help="The subtotal plus the tax."
          />
        </FieldGroup>

        <!-- Computed by the backend from the done payments: shown, never sent. -->
        <FieldGroup v-if="!isNew">
          <Field
            name="amount_paid"
            widget="monetary"
            label="Amount paid"
            readonly
            :options="{ currencyField: 'currency_code' }"
            help="The sum of the done payments."
          />
          <Field
            name="amount_residual"
            widget="monetary"
            label="Amount due"
            readonly
            :options="{ currencyField: 'currency_code' }"
          />
        </FieldGroup>
      </FormColumns>

      <FileInputWidget
        v-if="isNew"
        v-model="file"
        label="File"
        :accept="EXPENSE_FILE_ACCEPT"
        :max-bytes="EXPENSE_MAX_UPLOAD_BYTES"
        :error="fileError"
        :readonly="saving"
        help="The invoice or receipt, a PDF or an image of 20 MB at most. It cannot be replaced afterwards."
      />


      <Tabs v-model:value="tab" class="expense-form__tabs">
        <TabList>
          <Tab v-if="!isNew" value="payments">Payments</Tab>
          <Tab value="description">Description</Tab>
          <Tab v-if="hasFile" value="file">File</Tab>
        </TabList>
        <TabPanels>
          <TabPanel v-if="!isNew && id" value="payments">
            <ExpensePaymentListView
              :expense-id="id"
              :currency-code="(data?.currency_code as CurrencyCode | null) ?? null"
              :residual="record?.amount_residual ?? null"
              :disabled="dirty"
              @changed="refreshTotals"
            />
          </TabPanel>
          <TabPanel value="description">
            <Field name="description" widget="text" :options="{ rows: 6 }" />
          </TabPanel>
          <!-- An existing file is fixed: shown, never replaced. -->
          <TabPanel v-if="hasFile" value="file">
            <Field
              name="file_content"
              widget="file_viewer"
              :options="{ mimetypeField: 'file_mimetype' }"
            />
          </TabPanel>
        </TabPanels>
      </Tabs>
    </template>
  </FormView>
</template>

<style scoped>
.expense-form__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}

.expense-form__status {
  display: flex;
  gap: 0.5rem;
}

/* The panel's own padding sits flush with the fields above. */
.expense-form__tabs :deep(.p-tabpanels) {
  padding: 1rem 0 0;
}
</style>
